/* The Escheat in 2.5D (contract: docs/25d.md): the Tithe's walking foundry, about 1400 units tall. Only while is25d(); with the switch
   off nothing here runs and 04i draws the old top-down hull.
   Drawing only: 04i keeps its state, hitboxes and timing. The art is built round those hitboxes (sizes in world units):
     body (B.x, B.y), r 54     the hopper, a belly that hangs to just above the ground between the legs; its doors open with B.open
     gun, 72 ahead, r 16       the chin gun, hung from the hull on its post
     back of the body          the furnace core, a round grate low on the hopper
     feet B.feet               the four feet; knees and hips are solved from them
   Everything above (hull, furnace house, stack, mask, chimneys) is scenery that fades when it stands over the soldier.
   Sprites: assets/painted/e25-*.webp, layouts in escheat.json, baked by tools/bake/escheat25.sh and drawn with the pl25 helpers
   (07p-player25). The hull turns in 24 notches: the drawn heading clunks from one to the next, as a machine this size would.
   What it shows of the fight (all read from the boss, never written): B.rearUp (stomp), B.beamTell / beamOn / beamA / beamL (Audit),
   B.salvo (mortar slag), B.legBroke / legHp, B.kneel or B.stag (on its knees), B.phase and B.hot (burning, then overheated), B.dead.
   Pose: S.dz lowers or lifts the hull, S.hx/hy lean it round its hips and S.tx/ty lean the tower (world units sideways per unit of
   height; the tower hangs on a loose spring, so it whips and rocks after every blow). e25Pt gives the place of any point of the model in
   that pose; e25Lean puts it on the sprites.
   Hooks: 04i drawColoGround (e25Ground: queues everything), drawColoAir (e25Air: smoke, marks), coloLights (e25Lights), updateColossi
   (e25Tick, cosmetic, own random stream), spawnColossus (e25Preload); 09b-director dirShot (e25Shot); 09-render after the light pass
   (e25Over: beam, fire, glowing seams, slag; nothing there is dimmed by the night). */
const E25 = {
  K: 5, HIP: [43, 77, 250], ANKLE: 31, TH: 135, SH: 300, TOP: 1400, // hip in the hull's frame, ankle height, bone lengths
  names: ['e25-tower', 'e25-hull', 'e25-hopper', 'e25-gun', 'e25-foot', 'e25-thigh', 'e25-shin', 'e25-fallen', 'e25-slump'],
  CH: [[-25, -33, 1362], [-32, 22, 1272], [28, -27, 1202]], // chimney mouths
  FALL: 1.35, HIT: 3.0, KEEP: 40, // death: the furnace runs away until the tower starts to go, it hits the ground; seconds until the wreck has faded
  MASK: [84, 0, 945], REAR: 0.36, // where the beam comes out; how far it leans back when it rears
  SM: [], SC: [], BM: [], FR: {}, GL: [], gn: 0, spr: null, rnd: mulberry32(0xe25), ok: false, asked: false, lay: null
};
const e25Lit = () => typeof lit25Enabled === 'function' && lit25Enabled();
function e25Files() { const o = [], lit = e25Lit(); for (const n of E25.names) { o.push(n, n + '-s', n + '-g'); if (lit) o.push(n + '-n', n + '-h'); } return o.filter(f => !/(foot|thigh|shin)-g$/.test(f)); }
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'escheat25', files: (b, w) => is25d() && w && w.colo && w.colo.kind === 'foundry' ? e25Files() : [] }); // only for its own mission; e25Preload covers one spawned anywhere else
function e25Layouts() { // once, when the 2.5D view is on
  if (E25.lay) return E25.lay;
  return E25.lay = fetch(PAINT.base + 'escheat.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => {
    for (const name in m || {}) { const A = m[name], f = { c: name }; for (const l of 'nhgs') if (A.layers.includes(l)) f[l] = name + '-' + l;
      A.f = f; A.name = name; A.set = 'e25'; A.zmax *= E25.K; /* drawn at K times the model: heights for the light pass */  A.cut = true; A.sh = !!(f.s && A.scells.length); PL25.at[name] = A; PL25.meta[name] = A.meta; } // cut: the player's set doesn't load these
    E25.ok = !!m; }).catch(() => {});
}
if (V25.on) e25Layouts();
function e25Preload() { if (!is25d() || typeof pimg !== 'function' || !paintOn()) return; E25.asked = true; e25Layouts(); for (const f of e25Files()) pimg(f); }
function e25Ready() { return is25d() && E25.ok && P25.on && paintOn() && pl25Ok(...E25.names); }

const e25Ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* drawing state of one boss, made on first use */
function e25St(B) { return B.e25 || (B.e25 = { y: pl25Yaw(B.ang, 24), y0: 0, yt: 1, a: B.ang, dz: 0, sx: 0, sy: 0, vz: 0, op: 0, wake: -1, dir: 1, up: [0, 0, 0, 0], hop: {}, top: {}, legs: [{}, {}, {}, {}], smk: 0, hit: false, kick: 0,
  dzs: 0, hx: 0, hy: 0, jx: 0, jy: 0, jvx: 0, jvy: 0, tx: 0, ty: 0, tvx: 0, tvy: 0, ru: 0, kn: 0, kv: 0, bk: [0, 0, 0, 0], drag: [null, null, null, null], bon: 0, btl: 0, hot: 0, burn: 0, ph: 1, surge: 0, mz: [0, 0, 0], al: 1, fr: 0, chl: [0, 0, 0], scx: 1e9, scy: 0, bi: 0, bv: 1, lowA: 1, topA: 1, lgA: 1, gh: 0 }); }

/* ---------- pose ---------- */
const E25L = [0, 1, 2, 3].map(() => ({ hx: 0, hy: 0, hz: 0, kx: 0, ky: 0, kz: 0, ax: 0, ay: 0, az: 0, yt: 0, pt: 0, ys: 0, ps: 0, fy: 0, out: 0 }));
/* a point of the model (forward, right, up; world units) where the pose puts it now. Shared result: x, y on the ground plan, z absolute */
const E25P = { x: 0, y: 0, z: 0 };
function e25Pt(B, f, r, z) {
  const S = e25St(B), ca = Math.cos(S.a), sa = Math.sin(S.a), g = groundZ(B.x, B.y); let x = ca * f - sa * r, y = sa * f + ca * r; const o = E25P;
  if (B.dead && B.deadT > E25.FALL && z > 320) { const th = e25Tilt(B), c = Math.cos(th), q = Math.sin(th) * S.dir, K = V25.KZ, v = y * V25.KY - (z - 320) * K; o.x = B.x + S.sx + c * x - q / K * v; o.y = B.y + S.sy; o.z = g + 320 + S.dz - (q * K * x + c * v) / K; return o; } // exactly where e25Topple puts it on the sprite
  const low = z < 210 ? 0.35 : 1, h1 = (Math.min(z, 320) - 250) * low, h2 = Math.max(0, z - 320), up = z > 320 ? x * S.tx + y * S.ty : (x * S.hx + y * S.hy) * low; // the belly swings less than the hull
  o.z = g + z + S.dz - up; o.x = B.x + S.sx + x + S.hx * h1 + S.tx * h2; o.y = B.y + S.sy + y + S.hy * h1 + S.ty * h2; return o;
}
/* the same lean on a sprite, inside pl25Begin: pivot z0 above the ground (already moved sideways by ox, oy there), leaning lx, ly per unit of height */
function e25Lean(lx, ly, z0, ox, oy) {
  if (Math.abs(lx) + Math.abs(ly) < 0.002 && !ox && !oy) return; const KY = V25.KY, KZ = V25.KZ, P = PL25;
  if (P.shade) { const z = z0 + P.z, x0 = z * P.sx, y0 = z * P.sy * KY, q = P.sx * P.sx + P.sy * P.sy, a = lx * P.sx / q, b = ly * P.sx / q, c = lx * P.sy / q, d = ly * P.sy / q; // on the ground: the shadow of the axis swings along
    ctx.translate(x0 + ox, y0 + oy * KY); ctx.transform(1 + a, b * KY, c / KY, 1 + d, 0, 0); ctx.translate(-x0, -y0); return; }
  ctx.transform(...e25LeanM(lx, ly, z0 + P.z, ox, oy));
}
function e25LeanM(lx, ly, z, ox, oy) { const KY = V25.KY, KZ = V25.KZ, y = -z * KZ, d = Math.sqrt(Math.max(0.5, 1 - lx * lx - ly * ly)) - ly * KY / KZ; return [1, lx * KZ, -lx / KZ, d, ox + lx * y / KZ, y + oy * KY - d * y]; }
/* leg i: hip on the hull, ankle over the foot, knee bent up and outward. A broken one lies stretched out where it is dragged */
function e25Leg(B, i) {
  const S = e25St(B), L = E25L[i], f = B.feet[i], sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, ca = Math.cos(S.a), sa = Math.sin(S.a);
  const lx = sx * E25.HIP[0], ly = sy * E25.HIP[1], hj = hitOff(B.body), h0 = e25Pt(B, lx, ly, E25.HIP[2]); L.hx = h0.x + hj.x; L.hy = h0.y + hj.y; L.hz = h0.z;
  const sq = B.dead ? clamp(-S.dz / 190, 0, 1) : 0, ox = ca * sx * 0.55 - sa * sy, oy = sa * sx * 0.55 + ca * sy, ol = Math.hypot(ox, oy), nx = ox / ol, ny = oy / ol; // the way this leg points
  const D = S.bk[i] > 0 && S.drag[i], ru = sx > 0 ? S.ru : 0; let fx = f.x + nx * 70 * sq, fy = f.y + ny * 70 * sq; // the feet skid out as it goes down
  if (D) { const q = e25Ease(S.bk[i]); fx = lerp(f.x, D.x, q); fy = lerp(f.y, D.y, q); }
  L.up = D ? 0 : Math.max(0, (B.lift[i] || 0)) * 62 * (1 - ru) + ru * (150 + 7 * Math.sin(G.t * 23 + i * 2)); if (ru) { fx += (L.hx + nx * 40 - fx) * 0.35 * ru; fy += (L.hy + ny * 40 - fy) * 0.35 * ru; }
  const min = E25.SH - E25.TH + 3; let fz = groundZ(fx, fy) + E25.ANKLE * (D ? 1 - 0.45 * S.bk[i] : 1) + L.up;
  for (let k = 0; k < 24 && Math.hypot(fx - L.hx, fy - L.hy, fz - L.hz) < min; k++) { fx += nx * 8; fy += ny * 8; } // hull down low: the foot slides out to make room for the leg
  L.ax = fx; L.ay = fy; L.az = fz;
  const dx = L.ax - L.hx, dy = L.ay - L.hy, dz = L.az - L.hz, d = clamp(Math.hypot(dx, dy, dz), min - 1, E25.SH + E25.TH - 2), ux = dx / d, uy = dy / d, uz = dz / d;
  const a = (E25.TH * E25.TH - E25.SH * E25.SH + d * d) / (2 * d), h1 = Math.sqrt(Math.max(0, E25.TH * E25.TH - a * a)); let h = h1;
  let bx = nx, by = ny, bz = 0; const k = bx * ux + by * uy; bx -= ux * k; by -= uy * k; bz -= uz * k; const bl = Math.hypot(bx, by, bz) || 1;
  if (D) h *= 1 - 2 * e25Ease(S.bk[i]); // the knee of a broken one has gone through the wrong way: the thigh hangs, the shin drags flat over the ground
  L.kx = L.hx + ux * a + bx / bl * h; L.ky = L.hy + uy * a + by / bl * h; L.kz = L.hz + uz * a + bz / bl * h;
  const o = (p, q, r) => { const l = Math.hypot(p, q); return [Math.atan2(q, p), Math.atan2(r, l)]; };
  let t = o(L.kx - L.hx, L.ky - L.hy, L.kz - L.hz); L.yt = t[0]; L.pt = t[1]; t = o(L.ax - L.kx, L.ay - L.ky, L.az - L.kz); L.ys = t[0]; L.ps = t[1];
  L.fy = Math.atan2(oy, ox) + (D ? 0.5 * S.bk[i] : 0); L.out = D ? (L.ay + L.hy) / 2 - B.y : oy; L.key = D ? (L.ay + L.hy) / 2 : f.y; return L;
}

/* ---------- drawing (called by the depth queue: first a shadow pass, then the bodies) ---------- */
/* a limb whose joint is at x, y, h, pointing along yaw and pitch: the nearest cell, turned the few degrees that are left */
function e25Limb(name, x, y, h, yaw, pit) {
  const m = PL25.meta[name], P = m.pitches, n = m.yaws, pd = pit * 180 / Math.PI; let r = 0; for (let i = 1; i < P.length; i++) if (Math.abs(P[i] - pd) < Math.abs(P[r] - pd)) r = i;
  const c = pl25Yaw(yaw, n), y0 = c / n * TAU, p0 = P[r] * Math.PI / 180, J = m.J * E25.K, dx = x - PL25.x, dy = y - PL25.y, dz = h - PL25.gz;
  if (PL25.shade) { pl25Cell(name, r * n + c, dx, dy, dz - J, null, E25.K); return; }
  const ax = Math.cos(p0) * Math.cos(y0), ay = Math.cos(p0) * Math.sin(y0) * V25.KY - Math.sin(p0) * V25.KZ, bx = Math.cos(pit) * Math.cos(yaw), by = Math.cos(pit) * Math.sin(yaw) * V25.KY - Math.sin(pit) * V25.KZ;
  const rot = clamp(angDiff(Math.atan2(ay, ax), Math.atan2(by, bx)), -0.6, 0.6), k = clamp(Math.hypot(bx, by) / Math.max(0.1, Math.hypot(ax, ay)), 0.7, 1.4), sx = dx, sy = dy * V25.KY - dz * V25.KZ; // k: the foreshortening between the two pitches
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(by, bx)); ctx.scale(k, 1); ctx.rotate(-Math.atan2(by, bx) + rot); ctx.translate(-sx, -sy);
  pl25Cell(name, r * n + c, dx, dy, dz - J, null, E25.K); ctx.restore();
}
function e25See(o, x, y, r, h) { const a = v25Fade(o, x, y, r, h), m = V25.FADE_A; return clamp(0.13 + (a - m) / (1 - m) * 0.87, 0.13, 1); } // fainter than a rock would get: up to four parts of it stand in front of one another
function e25DrawLeg(i, B) {
  const S = e25St(B), L = e25Leg(B, i), f = S.legs[i];
  pl25Begin(L.ax, L.ay, 0); PL25.a = B.dead ? S.al : S.bk[i] > 0 ? e25See(f, (L.ax + L.hx) / 2, Math.max(L.ay, L.hy), Math.abs(L.ax - L.hx) / 2 + 40, 250) : e25See(f, L.ax, L.ay, 42, 300); S.lgA = Math.min(S.lgA, PL25.a); if (PL25.shade) PL25.a = S.al; const fl = B.legs[i].flash > 0 && !B.dead ? 0.35 : 0;
  PL25.fl = fl; pl25Cell('e25-foot', pl25Yaw(L.fy, 16), 0, 0, L.up, null, E25.K);
  e25Limb('e25-shin', L.kx, L.ky, L.kz, L.ys, L.ps); e25Limb('e25-thigh', L.hx, L.hy, L.hz, L.yt, L.pt); pl25End(); PL25.fl = 0;
}
/* one part of the body in the notch it is in, dissolving from the last one while it clunks over */
function e25Part(name, S, off, a) {
  if (PL25.shade && S.al === 1) a = 1; // a see-through tower still throws its shadow
  const t = S.yt; if (t < 1 && !PL25.shade) { PL25.a = a * Math.min(1, 2 - 2 * t); pl25Cell(name, S.y0 + off, 0, 0, 0, null, E25.K); PL25.a = a * Math.min(1, 2 * t); } else PL25.a = a;
  pl25Cell(name, (t < 0.5 && PL25.shade ? S.y0 : S.y) + off, 0, 0, 0, null, E25.K); PL25.a = a;
}
/* glow of a leaning part: its record for the bloom map (pl25GlowAll) gets the same matrix, and a copy is kept to light the sheet up again after the light pass (e25Over) */
function e25Glow1(n0, l) { const P = PL25, m = e25LeanM(l[0], l[1], l[2] + P.z, l[3], l[4]); for (let j = n0; j < P.gn; j++) { const e = P.G[j], q = E25.GL[E25.gn] || (E25.GL[E25.gn] = {}); E25.gn++; e.m = m; Object.assign(q, e); } }
const E25LN = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; // lean of belly, hull and tower this frame, as e25Lean takes it
function e25Leans(S) { const [a, b, c] = E25LN; a[0] = S.hx * 0.35; a[1] = S.hy * 0.35; a[2] = 250; a[3] = a[4] = 0; b[0] = S.hx; b[1] = S.hy; b[2] = 250; b[3] = b[4] = 0; c[0] = S.tx; c[1] = S.ty; c[2] = 320; c[3] = S.hx * 70; c[4] = S.hy * 70; }
/* chilled plates: the cell again, covered in rime on the side that faces ahead. One small canvas per part, redrawn when the hull turns */
function e25Frost(name, S, off, a) {
  const A = PL25.at[name], i = S.y + off, c = A.cells[i], im = pimg(A.f.c); if (!im) return; const F = E25.FR[name] || (E25.FR[name] = { i: -1, cv: null }), s = E25.K / A.ppu;
  if (F.i !== i || F.im !== im) { F.i = i; F.im = im; const cv = F.cv = document.createElement('canvas'); cv.width = c[2]; cv.height = c[3]; const g = cv.getContext('2d'), r = mulberry32(i * 31 + 5), an = S.y / 24 * TAU, ca = Math.cos(an), sa = Math.sin(an);
    g.drawImage(im, c[0], c[1], c[2], c[3], 0, 0, c[2], c[3]); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(176,214,238,.62)'; g.fillRect(0, 0, c[2], c[3]);
    for (let k = 0; k < 260; k++) { const x = r() * c[2], y = r() * c[3], q = 4 + r() * 20, t = r() * TAU; g.strokeStyle = 'rgba(240,250,255,' + (0.12 + 0.4 * r()) + ')'; g.lineWidth = 0.8 + r() * 1.6; g.beginPath(); for (let b = 0; b < 3; b++) { g.moveTo(x, y); g.lineTo(x + Math.cos(t + b * 1.05) * q, y + Math.sin(t + b * 1.05) * q); } g.stroke(); } // needles of rime
    g.globalCompositeOperation = 'destination-in'; const x0 = c[4] + ca * 78 / s, y0 = c[5] + (sa * 78 * V25.KY - (name === 'e25-hull' ? 275 : 110) * V25.KZ) / s, R = 160 / s, q = g.createRadialGradient(x0, y0, R * 0.25, x0, y0, R); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.55, 'rgba(0,0,0,.8)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, c[2], c[3]); }
  F.z = PL25.z; const an = S.y / 24 * TAU, ga = ctx.globalAlpha; ctx.globalAlpha = ga * a * S.fr * clamp(Math.sin(an) * 1.4 + 0.95, 0, 0.92); ctx.drawImage(F.cv, 0, 0, c[2], c[3], -c[4] * s, -PL25.z * V25.KZ - c[5] * s, c[2] * s, c[3] * s); ctx.globalAlpha = ga;
}
function e25Leant(name, S, off, a, l) { ctx.save(); const n = PL25.gn; e25Lean(...l); e25Part(name, S, off, a); if (S.fr > 0.01 && !PL25.shade && name !== 'e25-tower' && a > 0.01) e25Frost(name, S, off, a); ctx.restore(); if (!PL25.shade) e25Glow1(n, l); }
function e25DrawBody(B) {
  const S = e25St(B), ca = Math.cos(S.a), sa = Math.sin(S.a), low = B.dead ? S.al * (1 - e25Ease((B.deadT - 0.5) / 0.5)) : e25See(S.hop, B.x, B.y, 85, 330), top = B.dead ? S.al : e25See(S.top, B.x, B.y, 100, E25.TOP); S.lowA = low; S.topA = top;
  const run = B.dead ? e25Ease(B.deadT / E25.FALL) * clamp((E25.HIT - B.deadT) / 0.8, 0, 1) : 0, furn = B.dead ? 0.3 + 0.7 * run * (0.6 + 0.4 * Math.sin(G.t * 47)) : clamp(0.72 + 0.14 * Math.sin(G.t * 5) + 0.08 * Math.sin(G.t * 13.7) + 0.4 * S.hot + 0.5 * S.surge, 0, 1.3), tl = B.tell > 0 ? 0.5 + 0.5 * Math.sin(G.t * 20) : 0, fl = B.flash > 0 && !B.dead ? 0.22 : 0; e25Leans(S);
  const gun = () => { if (B.dead) return; const q = e25Pt(B, 72, 0, 100), i = pl25Yaw(B.gunA, 32), r = S.kick * 9, z = PL25.z, x = q.x - B.x - S.sx, y = q.y - B.y - S.sy; PL25.a = Math.max(low, 0.75); PL25.ga = 0.9;
    if (B.gunDead) return; PL25.fl = B.gun.flash > 0 ? 0.8 : 0; PL25.z = 0; pl25Cell('e25-gun', i, x - Math.cos(B.gunA) * r, y - Math.sin(B.gunA) * r, Math.max(-6, S.dz * 0.4 + S.ru * 70), null, E25.K); PL25.z = z; };
  const hj = hitOff(B.body); pl25Begin(B.x + S.sx + hj.x, B.y + S.sy + hj.y, S.dz); PL25.ga = furn; /* big hits rock it on its legs (04n-hits) */ const dz = S.dz, hz = Math.max(dz, -22); // on its knees the hull comes down over the belly, which can't sink into the ground
  if (sa <= 0) gun(); PL25.fl = fl; PL25.ga = furn;
  if (low > 0.01) { if (!B.dead) PL25.z = hz; PL25.ga = furn * (1 - 0.75 * S.fr); e25Leant('e25-hopper', S, S.op > 0.5 ? PL25.meta['e25-hopper'].yaws : 0, low, E25LN[0]); PL25.z = dz; }
  if (!PL25.shade && !B.dead && (tl > 0 || S.op > 0)) { PL25.a = 1; pl25Lamp(S.a, [30, 0, 60 - S.dz], '255,90,40', 90 + 40 * S.kn, (0.25 + 0.35 * tl + 0.3 * S.op + 0.3 * S.kn) * (1 - 0.7 * S.fr) * low); }
  if (sa > 0) gun(); PL25.fl = fl; PL25.ga = furn;
  if (B.dead && B.deadT >= E25.HIT) { pl25End(); PL25.fl = 0; return; }
  e25Leant('e25-hull', S, 0, B.dead ? S.al : low, E25LN[1]);
  if (B.dead && B.deadT > E25.FALL) e25Topple(B, S); else e25Leant('e25-tower', S, 0, top, E25LN[2]);
  pl25End(); PL25.fl = 0;
}
/* the tower keels over in the plane of the screen: what was its height lies along x, stretched out of the foreshortening */
function e25Tilt(B) { return Math.pow(clamp((B.deadT - E25.FALL) / (E25.HIT - E25.FALL), 0, 1), 2.7) * Math.PI / 2; }
function e25Topple(B, S) {
  const th = e25Tilt(B), c = Math.cos(th), s = Math.sin(th) * S.dir, K = V25.KZ, pz = 320; PL25.a = 1;
  if (PL25.shade) { if (th < 0.5) pl25Cell('e25-tower', S.y, 0, 0, 0, null, E25.K); return; }
  const y = -(pz + S.dz) * K; ctx.save(); ctx.translate(0, y); ctx.transform(c, s * K, -s / K, c, 0, 0); ctx.translate(0, -y); PL25.nh = th < 0.3; pl25Cell('e25-tower', S.y, 0, 0, 0, null, E25.K); ctx.restore(); PL25.nh = true;
}
function e25DrawWreck(k, B) { // k 0 = the hull on its broken legs, 1 = the tower beside it
  const S = e25St(B), y = B.y + (k ? 26 : 0), x = B.x + (k ? S.dir * 40 : 0), p = G.player; pl25Begin(x, y, 0);
  let a = S.al; if (!p.dead && p.y < y && p.y > y - 190 && (k ? (p.x - x) * S.dir > -20 && (p.x - x) * S.dir < 1060 : Math.abs(p.x - x) < 170)) a *= 0.55;
  PL25.a = a; PL25.ga = clamp(1.5 - (B.deadT - E25.HIT) / 20, 0.1, 1.4) * (0.8 + 0.2 * Math.sin(G.t * 6 + k)); pl25Cell(k ? 'e25-fallen' : 'e25-slump', k ? (S.dir > 0 ? 0 : 1) : pl25Yaw(B.ang, PL25.meta['e25-slump'].yaws), 0, 0, 0, null, E25.K); pl25End();
}
pl25Shadows('e25DrawLeg', 'e25DrawBody', 'e25DrawWreck');

/* ---------- hooks from 04i ---------- */
function e25Ground(B, vis) { // queues everything; true = drawn in 2.5D
  if (!e25Ready()) return false; const S = e25St(B); S.al = B.dead ? clamp((E25.KEEP - B.deadT) / 6, 0, 1) : 1; if (S.al <= 0) return true;
  d25Chunks(); d25DrawCracks(vis); d25DebrisShade(vis); const Sp = E25.SC.length ? e25Sprites() : null;
  for (const q of E25.SC) { if (!vis(q.x, q.y, 60)) continue; const s = q.s * 1.5; ctx.globalAlpha = 0.8 * clamp((q.life - q.t) / 3, 0, 1); ctx.drawImage(Sp.char[q.v], q.x - s, q.y + v25Lift(q.z) - s, s * 2, s * 2); } ctx.globalAlpha = 1;
  if (B.salvo && B.salvo.length) e25ShellShade(B);
  const x = w2sx(B.x), r = (B.dead ? 1150 : 330) * SCALE, y = w2sy(B.y, groundZ(B.x, B.y)); if (x < -r || x > VW + r || y < -330 * SCALE || y > VH + E25.TOP * V25.KZ * SCALE) return true;
  if (B.dead && B.deadT >= E25.HIT) { V25Q.add(B.y, e25DrawWreck, 0, B); V25Q.add(B.y + 26, e25DrawWreck, 1, B); return true; }
  for (let i = 0; i < 4; i++) { const L = e25Leg(B, i); V25Q.add(L.out < 0 ? Math.min(L.key, B.y - 1) : Math.max(L.key, B.y + 1), e25DrawLeg, i, B); }
  V25Q.add(B.y, e25DrawBody, B); S.lgA = 1; if (!B.dead) V25Q.add(B.y + 260, e25Ghost, B); return true;
}
/* Several faded parts in front of the soldier still add up to a wall, so he is drawn once more on top of them, faintly at first and then clearly */
function e25Ghost(B) {
  const p = G.player, S = B.e25, u = clamp((1 - Math.min(S.lowA, S.topA, S.lgA)) / 0.6, 0, 1); S.gh = p.dead || p.dropT > 0 ? 0 : u * 0.85; if (PL25.shade || S.gh < 0.03) return;
  const n = PL25.gn; ctx.save(); ctx.globalAlpha = S.gh; drawPlayer(p); ctx.restore(); PL25.gn = n; // his lights are in the bloom map already
}
function e25Air(B, vis) { // smoke above everything, then the marks
  if (!e25Ready()) return false; void vis; if (!FX.smokeMask) buildBlastSprites(); const g = ctx; if (D25.chunk) d25DrawDebris();
  const p = G.player, px = p.dead ? null : w2sx(p.x), py = p.dead ? 0 : w2sy(p.y, groundZ(p.x, p.y) + 30); // puffs that would hide the soldier thin out
  for (const q of E25.SM) { const k = q.t / q.life, s = q.s * (0.5 + 1.3 * Math.sqrt(k)), x = w2sx(q.x), y = w2sy(q.y, q.h); if (x < -s * SCALE || x > VW + s * SCALE || y < -s * SCALE || y > VH + s * SCALE) continue;
    g.save(); v25Up(g, q.x, q.y, q.h); g.rotate(q.a + k * q.w); g.globalAlpha = q.al * Math.min(1, k * 7) * Math.pow(1 - k, 1.2) * (px == null ? 1 : lerp(0.12, 1, clamp((Math.hypot(x - px, y - py) / SCALE - s * 0.55) / (s * 0.5 + 20), 0, 1))); g.drawImage(smokeSprite(q.c, q.v % FX.smokeMask.length), -s, -s, s * 2, s * 2); g.restore(); }
  g.globalAlpha = 1; if (!B.dead) e25Marks(B); return true;
}
/* brackets on what is worth shooting right now: the chin gun, the legs that can still be broken, the open belly, the furnace core while you
   stand behind it (from the sides too once it overheats), and all of it while it is down on its knees */
function e25Mark(x, y, z, r, w, col, a) {
  const g = ctx; g.save(); v25Up(g, x, y, z); g.globalAlpha = a; g.lineCap = 'round';
  for (let p = 0; p < 2; p++) { g.strokeStyle = p ? col : 'rgba(20,6,2,.75)'; g.lineWidth = p ? 2.6 : 5.4; g.beginPath(); for (let i = 0; i < 4; i++) { const a0 = w + i / 4 * TAU; g.moveTo(Math.cos(a0 - 0.42) * r, Math.sin(a0 - 0.42) * r); g.arc(0, 0, r, a0 - 0.42, a0 + 0.42); } g.stroke(); }
  g.restore();
}
function e25Weak(B, out) { // what the marks show: [what, x, y, height above the ground, radius, strength 0..1, hot 0/1]
  out.length = 0; if (!B.awake || B.dead) return out; const p = G.player, ca = Math.cos(B.ang), sa = Math.sin(B.ang), down = B.stag > 0 || B.kneel > 0;
  if (!B.gunDead) out.push(['gun', B.x + ca * 72, B.y + sa * 72, 24, 25, 0.85, 0]);
  for (let i = 0; i < 4; i++) if (B.legHp && B.legHp[i] > 0 && !(B.legBroke && B.legBroke[i])) { const L = B.legs[i]; out.push(['leg', L.x, L.y, 26, 20, down ? 1 : B.legs[i].flash > 0 ? 1 : 0.55, down ? 1 : 0]); }
  if (B.open > 0 || down) out.push(['belly', B.x, B.y, 60, 66, 1, 1]);
  const off = Math.abs(angDiff(B.ang, Math.atan2(p.y - B.y, p.x - B.x))), k = down ? 1 : B.open > 0 ? 0 : clamp((off - (B.phase > 2 ? 1.08 : 2.25)) / 0.15, 0, 1); if (k > 0) out.push(['core', B.x - ca * 62, B.y - sa * 62, 38, 38, k, 1]);
  if (!down && !(B.open > 0) && off < 0.9 && (B.brittle > 0 || B.beamOn)) out.push(['front', B.x + ca * 50, B.y + sa * 50, 105, 44, 1, B.brittle > 0 ? 2 : 1]); // frozen plates, or the furnace door wide open behind the beam
  return out;
}
const E25WK = [];
function e25Marks(B) {
  const w = B.t * 0.7, pu = 1 + 0.06 * Math.sin(B.t * 6); for (const [k, x, y, z, r, a, hot] of e25Weak(B, E25WK)) e25Mark(x, y, groundZ(x, y) + z, r * pu, k === 'belly' ? -w : w, hot === 2 ? '#a8ecff' : hot ? '#ffe2a8' : '#ffb45a', a);
}
function e25Lights(B, L, E) { // replaces the factory's lights in coloLights
  if (!e25Ready()) return false; const S = e25St(B), ca = Math.cos(S.a), sa = Math.sin(S.a), fk = 0.85 + 0.15 * Math.sin(G.t * 7.3), g = groundZ(B.x, B.y), pt = typeof lit25Light === 'function';
  const at = (d, z, r, c, a) => { const x = B.x + ca * d, y = B.y + sa * d; L(x, y, r, c, a * fk); if (pt) lit25Light(x, y, g + z, r, c, a * 1.3 * fk, false); void E; };
  at(-105, 70, 260, '255,140,50', 0.6); at(95, 60, 200, '255,90,60', 0.3); if (B.open > 0 || B.tell > 0) at(0, 60, 330, '255,120,50', B.open > 0 ? 0.85 : 0.4 + 0.3 * Math.sin(G.t * 20)); L(B.x, B.y, 420, '255,130,60', 0.16);
  if (S.kn > 0.05) at(20, 50, 420, '255,130,50', 0.9 * S.kn * (1 - 0.8 * S.fr)); if (S.fr > 0.05) { at(120, 200, 300, '130,200,255', 0.38 * S.fr); } if (S.hot > 0.05) { L(B.x, B.y, 620, '255,90,30', 0.4 * S.hot * fk); const q = Math.max(0, Math.sin(G.t * 11)); L(B.x, B.y, 700, '255,30,20', 0.22 * S.hot * q); }
  if (S.btl > 0.02) at(90, 30, 300, '255,140,60', 0.5 * S.btl); if (S.bon > 0.02) { const q = e25BeamEnd(B); L(q.x, q.y, 430, '255,190,120', 0.95 * S.bon * fk); L(lerp(B.x, q.x, 0.7), lerp(B.y, q.y, 0.7), 260, '255,120,60', 0.5 * S.bon); E(q.x, q.y + v25Lift(q.z), 130, '255,170,90', 0.8 * S.bon); }
  for (let i = 0; i < 3; i++) if (S.mz[i] > 0.05) { const q = e25Pt(B, ...E25.CH[i]); E(q.x, q.y + v25Lift(q.z), 170, '255,170,80', S.mz[i]); }
  // floodlights on the tower's near side, too high to reach the ground. The light pass stores heights up to LIT25.HMAX: a point above that is read as one at HMAX further north
  if (pt && !B.dead) for (let i = 0; i < 3; i++) { const z = 480 + i * 330, m = LIT25.HMAX, o = Math.max(0, z - m); lit25Light(B.x + (i - 1) * 110, B.y + 230 - o * V25.KZ / V25.KY, g + Math.min(z, m) + 20, 440, '255,200,150', 1.1 * (0.25 + 0.75 * DN.dark), false); }
  return true;
}
/* framing for the director: the whole tower when it wakes and when it falls, the fight round its legs in between. Returns the zoom floor */
function e25Shot(B) {
  const S = e25St(B);
  if (B.dead) { const f = e25Tilt(B) / (Math.PI / 2); dirSee(B.x, B.y, 330 + E25.TOP * 0.75 * (1 - f), 150); if (B.deadT > E25.FALL) dirSee(B.x + S.dir * 900 * f, B.y, 200, 100); return DIR_K.boss; }
  if (S.wake >= 0 && S.wake < 4.2) { dirSee(B.x, B.y, E25.TOP + 40, 150); return DIR_K.boss; }
  if (B.phaseT > 0.4) { dirSee(B.x, B.y, 1000, 160); return DIR_K.boss; } // the roar: look up at it
  if (B.beamTell > 0 || S.bon > 0) { dirSee(B.x, B.y, 960, 150); if (S.bon > 0) { const q = e25BeamEnd(B); if (Math.hypot(q.x - G.player.x, q.y - G.player.y) < 620) dirSee(q.x, q.y, 40, 60); } return 0.46; } // the mask and where it is burning
  if (B.rearUp > 0.05 || (B.salvo && B.salvo.some(q => q.t < q.T * 0.35))) { dirSee(B.x, B.y, B.rearUp > 0.05 ? 700 : 900, 170); return 0.54; }
  if (B.kneel > 0 || B.stag > 0) { dirSee(B.x, B.y, 420, 260); return DIR_K.lane; }
  dirSee(B.x, B.y, 520, 160); return DIR_K.lane;
}

/* ---------- light and fire, after the light pass (09-render): upright frame, x east, Y = d25Y(y, z) down the screen ---------- */
function e25Sprites() {
  if (E25.spr) return E25.spr; const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, S = E25.spr = {};
  const strip = (rgb, f) => { const c = mk(64, 8), g = c.getContext('2d'), I = g.createImageData(64, 8), D = I.data; for (let i = 0; i < 512; i++) { const u = Math.abs(((i % 64) + 0.5) / 32 - 1); D[i * 4] = rgb[0]; D[i * 4 + 1] = rgb[1]; D[i * 4 + 2] = rgb[2]; D[i * 4 + 3] = 255 * clamp(f(u), 0, 1); } g.putImageData(I, 0, 0); return c; };
  const halo = u => (0.7 * Math.exp(-u * u * 7) + 0.3 * Math.exp(-u * 3)) * (1 - u * u) * (1 - u * u);
  S.red = strip([255, 62, 16], halo); S.org = strip([255, 138, 48], halo); S.yel = strip([255, 214, 140], halo); S.wht = strip([255, 247, 232], u => clamp((1 - u) * 2.6, 0, 1));
  { const W = 64, H = 256, c = mk(W, H), g = c.getContext('2d'), I = g.createImageData(W, H), D = I.data; // braided filaments that run down the beam (tiles along it)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5) / W * 2 - 1, a = y / H * TAU; let v = 0; for (let q = 0; q < 4; q++) { const m = 0.6 * Math.sin(a * (1 + q) + q * 1.9) * (0.6 + 0.4 * Math.sin(a * 2 + q)), w = 0.05 + 0.05 * Math.sin(a * 3 + q * 2.2) ** 2; v += Math.exp(-(((u - m) / w) ** 2)) * (0.3 + 0.7 * Math.sin(a * (2 + q) + q * 3) ** 2); }
      const p = (y * W + x) * 4; D[p] = 255; D[p + 1] = 196; D[p + 2] = 110; D[p + 3] = 255 * clamp(v * (1 - u * u), 0, 1); } g.putImageData(I, 0, 0); S.fil = c; }
  { const r = mulberry32(77), N = 96, blob = (hot) => { const c = mk(N, N), g = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * N * 0.27, s = N * (0.07 + r() * 0.14), x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, s), k = hot; q.addColorStop(0, k ? 'rgba(255,226,150,.8)' : 'rgba(12,8,6,.8)'); q.addColorStop(0.5, k ? 'rgba(255,120,30,.5)' : 'rgba(14,9,7,.5)'); q.addColorStop(1, k ? 'rgba(200,30,0,0)' : 'rgba(14,9,7,0)'); g.fillStyle = q; g.fillRect(0, 0, N, N); } return c; };
    S.melt = [blob(1), blob(1), blob(1)]; S.char = [blob(0), blob(0), blob(0)]; }
  return S;
}
function e25Fl() { // the flame sheet of 08f-fx25, baked here when that runs without it (Canvas 2D, low graphics)
  if (FX25.B && FX25.B.fl) return FX25.B.fl; if (fx25On()) { fx25Ready(); return FX25.B.fl; }
  FX25.tmp = FX25.tmp || { V: fx25Vol(4, 11) }; FX25.B = FX25.B || {}; fx25BakeFlames(); return FX25.B.fl;
}
/* ground line for the depth test: heights are stored up to LIT25.HMAX, so a point above that is read as one further north */
function e25Line(y, z, g) { if (LIT25.on) lit25Line(y - Math.max(0, z - g - LIT25.HMAX) * V25.KZ / V25.KY); }
/* a strip from one screen point to another: im is stretched along it, w wide, cut into n pieces so that each has its own depth */
function e25Strip(g, im, x0, Y0, x1, Y1, w, a, n, line, v0, vl) {
  if (a < 0.01) return; const dx = x1 - x0, dy = Y1 - Y0, l = Math.hypot(dx, dy) || 1, H = im.height; g.save(); g.translate(x0, Y0); g.rotate(Math.atan2(dy, dx) - Math.PI / 2); g.globalAlpha = Math.min(1, a);
  for (let i = 0; i < n; i++) { if (line) line((i + 0.5) / n); const s = l / n; if (vl === undefined) g.drawImage(im, 0, 2, im.width, 4, -w / 2, i * s, w, s + 0.3); else { // vl: world length of one repeat, v0: how far it has run
      let p = i * s; const e = p + s; while (p < e - 0.01) { const u = (((p - v0) / vl) % 1 + 1) % 1, q = Math.min(e - p, (1 - u) * vl); g.drawImage(im, 0, u * H, im.width, Math.max(0.5, q / vl * H), -w / 2, p, w, q); p += q; } } }
  g.restore();
}
function e25Halo(g, rgb, x, Y, r, a, q) { if (a < 0.01) return; g.globalAlpha = Math.min(1, a); g.drawImage(lightSprite(rgb), x - r, Y - r * (q || 1), r * 2, r * 2 * (q || 1)); }
function e25Flame(g, im, x, Y, s, ph, a) { if (a < 0.02) return; const f = ((G.t * 19 + ph * 7) | 0) % FX25_FLM, v = (ph | 0) & 1, h = s * 1.9 * (0.92 + 0.08 * Math.sin(G.t * 9 + ph)); g.globalAlpha = Math.min(1, a); g.drawImage(im, f * FX25_FW, v * FX25_FH, FX25_FW, FX25_FH, x - s * 0.9 + G.wind.x * s * 0.004, Y - h * 1.9, s * 1.8, h * 2); }

/* bands of the machine that glow when it overheats: height, half size forward and sideways, how much the corners are cut */
const E25BD = [[230, 75, 62, 17], [288, 89, 76, 26], [330, 84, 84, 28], [410, 83, 83, 28], [488, 86, 86, 28], [570, 64, 61, 18], [635, 63, 60, 18], [700, 64, 61, 18], [850, 74, 69, 22], [1015, 77, 72, 23]];
/* where windows burn out: forward, right, up, size, and from which phase */
const E25FL = [[62, -21, 590, 30, 2], [62, 22, 655, 26, 2], [-3, 60, 650, 28, 2], [83, 38, 340, 34, 2], [18, -84, 340, 34, 2], [100, -62, 512, 44, 3], [62, 21, 590, 30, 3], [24, -60, 650, 30, 3], [-90, 64, 512, 40, 3], [70, 40, 842, 36, 3], [83, -38, 450, 26, 3], [-62, -20, 650, 30, 2], [-82, 30, 342, 34, 2], [-70, -44, 842, 34, 3]];
function e25Seams(g, B, S, k, wave) { // k = heat; wave(z) = extra light of the overload running up the tower
  const Sp = e25Sprites(), ca = Math.cos(S.a), sa = Math.sin(S.a), g0 = groundZ(B.x, B.y);
  for (let i = 0; i < E25BD.length; i++) { const [z, a, b, c] = E25BD[i], fk = 0.72 + 0.2 * Math.sin(G.t * 6.1 + i * 2.3) + 0.12 * Math.sin(G.t * 17 + i), h = Math.max(k * fk * (1 - 0.35 * z / 1100), wave ? wave(z) : 0) * (z < 300 ? S.lowA : S.topA); if (h < 0.03) continue;
    const P = [[a, -(b - c)], [a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b]];
    for (let j = 0; j < 8; j++) { const p = P[j], q = P[(j + 1) % 8], nx = q[1] - p[1], ny = p[0] - q[0], wy = sa * nx + ca * ny; if (wy < 4) continue; // only faces that look at the camera
      let o = e25Pt(B, p[0], p[1], z); const x0 = o.x, y0 = o.y, z0 = o.z; o = e25Pt(B, q[0], q[1], z); const f = clamp(wy / Math.hypot(nx, ny) * 1.6, 0.3, 1) * h, x1 = o.x, y1 = o.y, z1 = o.z; e25Line(Math.max(y0, y1) + 6, z, 0); void g0;
      e25Strip(g, Sp.red, x0, d25Y(y0, z0), x1, d25Y(y1, z1), 46, f * 0.75, 1); e25Strip(g, Sp.org, x0, d25Y(y0, z0), x1, d25Y(y1, z1), 15, f, 1); e25Strip(g, Sp.yel, x0, d25Y(y0, z0), x1, d25Y(y1, z1), 6, f * f, 1); } }
}
const E25BE = { x: 0, y: 0, z: 0 };
function e25BeamEnd(B) { const o = E25BE; o.x = B.beamX == null ? B.x + Math.cos(B.ang) * 600 : B.beamX; o.y = B.beamY == null ? B.y + Math.sin(B.ang) * 600 : B.beamY; o.z = groundZ(o.x, o.y) + (B.beamHit ? 22 : 0); return o; /* on cover it bites a little above its foot */ }
/* the Audit: white-hot from the mask to the ground, the strip of ground under it glowing along its whole length (that is where it burns you) */
function e25Beam(g, B, S) {
  const Sp = e25Sprites(), m = e25Pt(B, ...E25.MASK), mx = m.x, my = m.y, mz = m.z, g0 = groundZ(B.x, B.y), t = G.t, vis = clamp(Math.sin(S.a) * 3 + 1.2, 0, 1) * S.topA; // the mask looks away when it faces north
  const MY = d25Y(my, mz), n = LIT25.on ? 14 : 1;
  if (S.btl > 0.01 && S.bon < 0.5) { // it draws breath: light gathers on the mask, sparks run in, a red thread shows where it is going to start
    const k = S.btl, j = 0.85 + 0.15 * Math.sin(t * 53), e = e25BeamEnd(B); g.globalCompositeOperation = 'lighter'; e25Line(my + 20, mz, g0);
    e25Halo(g, '255,80,30', mx, MY, 90 + 230 * k, 0.75 * k * vis * j); e25Halo(g, '255,190,110', mx, MY, 40 + 90 * k * k, k * vis * j); e25Halo(g, '255,250,235', mx, MY, 14 + 46 * k * k * k, k * vis);
    e25Strip(g, Sp.wht, mx - 250 * k, MY, mx + 250 * k, MY, 7 * k, 0.8 * k * k * vis, 1); // a flare across the slits
    for (let i = 0; i < 18; i++) { const u = (t * (1.1 + (i % 5) * 0.17) + i * 0.377) % 1, a = i * 2.4 + Math.floor(t * 1.1 + i * 0.377), r = 260 * (1 - u) + 14, l = 46 * (1 - u) + 10, c = Math.cos(a), s = Math.sin(a) * 0.8; e25Strip(g, Sp.yel, mx + c * (r + l), MY + s * (r + l), mx + c * r, MY + s * r, 5, u * k * vis, 1); }
    const f = t => e25Line(lerp(my, e.y, t), lerp(mz, e.z, t), g0); e25Strip(g, Sp.red, mx, MY, e.x, d25Y(e.y, e.z), 9, 0.65 * k * (0.6 + 0.4 * Math.sin(t * 30)), n, f); e25Line(e.y + 10, e.z, g0); e25Halo(g, '255,60,30', e.x, d25Y(e.y, e.z), 60 + 14 * Math.sin(t * 20), 0.8 * k, V25.KY); }
  if (S.bon > 0.01) {
    const k = S.bon, e = e25BeamEnd(B), EY = d25Y(e.y, e.z), fl = 0.9 + 0.1 * Math.sin(t * 61) * Math.sin(t * 37), L = Math.hypot(e.x - mx, EY - MY); g.globalCompositeOperation = 'lighter';
    { const u = clamp(120 / (B.beamL || 600), 0, 0.9), gx = lerp(B.x, e.x, u), gy = lerp(B.y, e.y, u), f = q => e25Line(lerp(gy, e.y, q), 0, 0); e25Strip(g, Sp.red, gx, d25Y(gy, groundZ(gx, gy)), e.x, EY, 120 * V25.KY, 0.55 * k * fl, LIT25.on ? 6 : 1, f); e25Strip(g, Sp.org, gx, d25Y(gy, groundZ(gx, gy)), e.x, EY, 34 * V25.KY, 0.6 * k, LIT25.on ? 6 : 1, f); }
    const f = q => e25Line(lerp(my, e.y, q) + 8, lerp(mz, e.z, q), g0); // depth along it
    { const p = G.player, py = d25Y(p.y, groundZ(p.x, p.y) + 16), u = clamp(((p.x - mx) * (e.x - mx) + (py - MY) * (EY - MY)) / (L * L || 1), 0, 1), d = Math.hypot(p.x - lerp(mx, e.x, u), py - lerp(MY, EY, u)), out = B.beamX0 != null && foundrySeg2(B, p.x, p.y) > (FDRY.beamW + 14) ** 2; S.bv += ((out && !p.dead && d < 75 ? 0.1 : 1) - S.bv) * 0.2; } // overhead it only crosses him in the picture: it thins out so he stays in sight
    const bv = S.bv;
    e25Strip(g, Sp.red, mx, MY, e.x, EY, 230 * k, 0.5 * k * fl * bv, n, f); e25Strip(g, Sp.org, mx, MY, e.x, EY, 104 * k, 0.85 * k * fl * bv, n, f);
    e25Strip(g, Sp.fil, mx, MY, e.x, EY, 74 * k, 0.8 * k * bv, n, f, t * 2600, 300); e25Strip(g, Sp.fil, mx, MY, e.x, EY, 46 * k, 0.9 * k * bv, n, f, t * 3900 + 90, 210);
    e25Strip(g, Sp.yel, mx, MY, e.x, EY, 52 * k, k * bv, n, f); e25Strip(g, Sp.wht, mx, MY, e.x, EY, (17 + 3 * Math.sin(t * 43)) * k, k * bv, n, f);
    e25Line(my + 20, mz, g0); e25Halo(g, '255,150,70', mx, MY, 230 * fl, 0.8 * k * vis); e25Halo(g, '255,248,232', mx, MY, 72, k * vis);
    e25Line(e.y + 26, 0, 0); e25Halo(g, '255,90,30', e.x, EY, 330 * fl, 0.75 * k * (0.3 + 0.7 * bv), V25.KY); e25Halo(g, '255,190,110', e.x, EY - 10, 150 * fl, 0.95 * k * bv, 0.8); e25Halo(g, '255,250,238', e.x, EY - 6, 62, k * (0.4 + 0.6 * bv), 0.85);
    for (let q = 0; q < 2; q++) { const u = (t * 2.6 + q * 0.5) % 1; e25Halo(g, '255,120,50', e.x, EY, 60 + 190 * u, 0.5 * k * (1 - u), V25.KY); }
    const im = e25Fl(); g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 6; i++) { const a = i * 2.4 + Math.floor(t * 9 + i * 0.4), r = 16 + (i * 13) % 34, y = e.y + Math.sin(a) * r; e25Line(y + 20, 0, 0); e25Flame(g, im, e.x + Math.cos(a) * r, d25Y(y, e.z), (24 + (i * 7) % 18) * (0.55 + 0.45 * bv), i * 3.1, 0.9 * k * bv); }
    if (bv < 0.8 && !G.player.dead) { const p = G.player, Y = d25Y(p.y, groundZ(p.x, p.y)); e25Line(p.y + 90, 0, 0); g.globalAlpha = (0.8 - bv) * 1.3; for (let i = 0; i < 2; i++) { g.strokeStyle = i ? '#fff4c8' : 'rgba(20,8,2,.8)'; g.lineWidth = i ? 2 : 5; g.beginPath(); g.ellipse(p.x, Y, 21, 21 * V25.KY, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1; } // where he stands, through the glare
  }
}
/* a mortar shell: one arc from the chimney's mouth to the middle of its mark. u = share of the flight; shared result (x, y ground plan, z absolute) */
const E25SH = { x: 0, y: 0, z: 0 }, E25AP = 620;
function e25Shell(q, u) { const o = E25SH; if (q.e25x == null) { q.e25x = q.x0; q.e25y = q.y0; q.e25z = groundZ(q.x0, q.y0) + E25.CH[q.k || 0][2]; q.e25g = groundZ(q.x, q.y); }
  u = clamp(u, 0, 1); o.x = q.e25x + (q.x - q.e25x) * u; o.y = q.e25y + (q.y - q.e25y) * u; o.z = lerp(q.e25z, q.e25g, u) + 4 * E25AP * u * (1 - u); return o; }
function e25ShellShade(B) { // on the ground: a shadow that runs to the mark and closes up as the shell comes down
  for (const q of B.salvo) { const u = q.t / (q.T || 1); if (!(u > 0 && u < 1)) continue; const o = e25Shell(q, u), h = o.z - groundZ(o.x, o.y), k = clamp(1 - h / 1500, 0.1, 1), r = 13 + h * 0.022; ctx.save(); ctx.translate(0, v25Lift(groundZ(o.x, o.y))); coloShadow(o.x + h * D25.SX * 0.12, o.y + h * D25.SY * 0.12, r * 1.25, r, 0.2 + 0.45 * k * k); ctx.restore(); }
}
function e25Salvo(g, B, S) {
  const Sp = e25Sprites(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) if (S.mz[i] > 0.02) { const q = e25Pt(B, ...E25.CH[i]), Y = d25Y(q.y, q.z), k = S.mz[i], u = 1 - k; e25Line(q.y + 40, q.z, 0); e25Halo(g, '255,120,40', q.x, Y - 50 * u, 130 + 150 * u, k * 0.9); e25Halo(g, '255,236,190', q.x, Y - 20, 70 * k + 10, k); e25Strip(g, Sp.org, q.x, Y + 8, q.x, Y - 260 * Math.sqrt(k), 90 * k + 14, k, 1); e25Strip(g, Sp.wht, q.x, Y + 6, q.x, Y - 160 * Math.sqrt(k), 32 * k, k, 1); }
  for (const q of B.salvo || []) { const u = q.t / (q.T || 1); if (!(u >= 0 && u < 1)) continue; if (LIT25.on) lit25Line(null);
    let o = e25Shell(q, u), x = o.x, Y = d25Y(o.y, o.z), px = x, pY = Y; const hx = x, hY = Y, n = fxOn() ? 9 : 5, st = 0.2 / n;
    for (let i = 1; i <= n && u - i * st > 0; i++) { o = e25Shell(q, u - i * st); x = o.x; Y = d25Y(o.y, o.z); const k = 1 - i / (n + 1); e25Strip(g, Sp.red, x, Y, px, pY, 46 * k + 8, 0.8 * k, 1); e25Strip(g, Sp.org, x, Y, px, pY, 24 * k + 3, k, 1); if (k > 0.5) e25Strip(g, Sp.yel, x, Y, px, pY, 11 * k, k, 1); px = x; pY = Y; }
    e25Halo(g, '255,120,40', hx, hY, 78, 0.85); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; // the slag itself: a dark crust over a white-hot heart
    g.save(); g.translate(hx, hY); g.rotate(G.t * 7 + q.x); g.drawImage(Sp.char[(q.k || 0) % 3], -25, -25, 50, 50); g.globalCompositeOperation = 'lighter'; g.drawImage(Sp.melt[(q.k || 0) % 3], -21, -21, 42, 42); g.restore(); e25Halo(g, '255,240,205', hx, hY, 22, 0.9); }
}
/* what sets the furnace off once it is dying: a wave of light climbs the tower, faster and faster, until everything glows */
function e25Wave(B) { const u = clamp(B.deadT / E25.FALL, 0, 1), f = u * u * 5.2, out = clamp((E25.HIT - B.deadT) / 0.5, 0, 1); return z => { const p = (f - z / 1100) % 1, w = f > z / 1100 ? Math.exp(-p * 4.2) : 0; return clamp(w * (0.6 + 0.8 * u) + u * u * 0.9, 0, 1.4) * out; }; }
function e25Boom(x, y, z, r) { // an explosion at height z on the tower
  if (fx25On()) { fx25Blast(x, y, Math.max(0, z - groundZ(x, y)), r, Math.random() < 0.5 ? 'c' : 'a'); return; }
  if (E25.BM.length < 26) E25.BM.push({ x, y, z, r, t: 0, v: Math.random() * TAU }); addLight(x, y, r * 4, '255,150,70', 0.4, 0.8);
}
/* one frame of everything above the light. From draw() in 09-render, on every renderer; sx, sy = this frame's shake */
function e25Over(sx, sy) {
  if (!E25.ok || !(G.colossi || []).some(B => B.kind === 'foundry')) { E25.gn = 0; return; } if (!e25Ready()) return; if (!FX.smokeMask) buildBlastSprites();
  const g = ctx, Sp = e25Sprites(); g.save(); worldMul(g, sx, sy); g.scale(1, 1 / V25.KY); if (LIT25.on) lit25Depth(true); g.globalCompositeOperation = 'lighter';
  for (const q of E25.SC) { const c = 1 - q.t / q.hot; if (c <= 0) continue; const s = q.s * (1 + 0.15 * q.t), Y = d25Y(q.y, q.z); e25Line(q.y + s * 0.5, 0, 0); g.globalAlpha = Math.min(1, c * 1.5) * (0.85 + 0.15 * Math.sin(G.t * 7 + q.x)); g.drawImage(Sp.melt[q.v], q.x - s, Y - s * V25.KY, s * 2, s * 2 * V25.KY); if (c > 0.55) e25Halo(g, '255,200,120', q.x, Y, s * 1.1, (c - 0.55) * 1.6, V25.KY); }
  for (const B of G.colossi) { if (B.kind !== 'foundry' || !B.e25) continue; const S = e25St(B); if (B.dead && B.deadT > 34) continue; const g0 = groundZ(B.x, B.y), im = e25Fl();
    const wave = B.dead && B.deadT < E25.HIT ? e25Wave(B) : null, over = wave ? e25Ease(B.deadT / E25.FALL) : 0, up = Math.max(S.hot * 0.42, S.surge * 0.9, over);
    g.globalCompositeOperation = 'lighter';
    if (up > 0.02) for (let i = 0; i < E25.gn; i++) { const e = E25.GL[i], G0 = pimg(e.A.f.g); if (!G0) continue; const c = e.c, q = G0.naturalWidth / e.A.w; g.save(); g.translate(e.wx, d25Y(e.wy, e.gz)); g.transform(...e.m); g.globalAlpha = clamp(up * e.a * (0.8 + 0.2 * Math.sin(G.t * 31)), 0, 1); e25Line(e.wy + 60, 0, 0); g.drawImage(G0, c[0] * q, c[1] * q, c[2] * q, c[3] * q, e.x, e.y, e.w, e.h); g.restore(); }
    if (S.hot > 0.02 || S.surge > 0.02 || wave) e25Seams(g, B, S, Math.max(S.hot, S.surge), wave);
    if (!B.dead || B.deadT < E25.FALL + 0.4) e25Lamps(g, B, S);
    if (!B.dead || B.deadT < E25.HIT) { const lv = B.dead ? 3 : S.burn; g.globalCompositeOperation = 'source-over'; const sa = Math.sin(S.a), ca = Math.cos(S.a); if (lv > 1) for (let i = 0; i < E25FL.length; i++) { const [f, r, z, s, ph] = E25FL[i], k = clamp(lv - ph + 1, 0, 1) * clamp((sa * f + ca * r) / 60 + 0.35, 0, 1); if (k < 0.05) continue; const q = e25Pt(B, f, r, z); e25Line(q.y + 14, q.z, g0); e25Flame(g, im, q.x, d25Y(q.y, q.z), s * (0.7 + 0.5 * k) * (B.dead ? 1.5 : 1), i * 2.7, k * (z < 300 ? S.lowA : Math.max(0.3, S.topA))); }
      g.globalCompositeOperation = 'lighter'; if (lv > 1) for (let i = 0; i < E25FL.length; i++) { const [f, r, z, s, ph] = E25FL[i], k = clamp(lv - ph + 1, 0, 1) * clamp((sa * f + ca * r) / 60 + 0.35, 0, 1); if (k < 0.05) continue; const q = e25Pt(B, f, r, z); e25Line(q.y + 14, q.z, g0); e25Halo(g, '255,120,40', q.x, d25Y(q.y, q.z) - s * 0.7, s * 2.6, 0.5 * k * S.topA * (0.85 + 0.15 * Math.sin(G.t * 13 + i))); } }
    if (!B.dead) { for (let i = 0; i < 4; i++) if (S.bk[i] > 0) { const L = e25Leg(B, i), k = 0.5 + 0.5 * Math.sin(G.t * 23 + i) * Math.sin(G.t * 9); e25Line(L.ky + 30, L.kz, g0); e25Halo(g, '255,110,40', L.kx, d25Y(L.ky, L.kz), 52, 0.55 + 0.4 * k); e25Halo(g, '255,240,210', L.kx, d25Y(L.ky, L.kz), 15, k); }
      if (S.kn > 0.05 || S.hot > 0.3) { const q = e25Pt(B, -64, 0, 75), k = Math.max(S.kn, S.hot * 0.6), f = clamp(0.55 - Math.sin(S.a), 0, 1); e25Line(q.y + 10, 0, 0); e25Halo(g, '255,140,50', q.x, d25Y(q.y, q.z), 190, 0.8 * k * f); e25Halo(g, '255,246,220', q.x, d25Y(q.y, q.z), 58 + 8 * Math.sin(G.t * 27), k * f); } // the core flares
      if (S.kn > 0.05) { const q = e25Pt(B, 30, 0, 70); e25Line(q.y + 80, 0, 0); e25Halo(g, '255,130,50', q.x, d25Y(q.y, q.z), 230, 0.5 * S.kn * (1 - 0.8 * S.fr) * (0.85 + 0.15 * Math.sin(G.t * 19)), 0.8); }
      if (S.fr > 0.03) for (const n of ['e25-hull', 'e25-hopper']) { const F = E25.FR[n], A = PL25.at[n]; if (!F || !F.cv) continue; const c = A.cells[F.i], q = E25.K / A.ppu, a = S.lowA * S.fr * clamp(Math.sin(S.a) * 1.4 + 0.95, 0, 1); if (a < 0.03) continue; // the rime glitters
        g.save(); g.translate(B.x + S.sx, d25Y(B.y + S.sy, g0)); g.transform(...e25LeanM(...(l => [l[0], l[1], l[2] + S.dz, l[3], l[4]])(E25LN[n === 'e25-hull' ? 1 : 0]))); e25Line(B.y + 60, 0, 0); g.globalAlpha = 0.27 * a * (0.9 + 0.1 * Math.sin(G.t * 9)); g.drawImage(F.cv, 0, 0, c[2], c[3], -c[4] * q, -F.z * V25.KZ - c[5] * q, c[2] * q, c[3] * q); g.restore(); }
      e25Beam(g, B, S); e25Salvo(g, B, S); }
    else if (B.deadT >= E25.HIT) { const t = B.deadT - E25.HIT, k = clamp((22 - t) / 8, 0, 1) * Math.min(1, t * 3); if (k > 0) for (let i = 0; i < 15; i++) { const u = (i * 0.618) % 1, x = B.x + S.dir * (i < 3 ? -40 + i * 40 : 90 + 900 * u), y = B.y + 26 + ((i * 37) % 50) - 6, h = 40 + ((i * 29) % 50), s = (24 + ((i * 17) % 34)) * (0.6 + 0.4 * k); g.globalCompositeOperation = 'source-over'; e25Line(y + 40, 0, 0); e25Flame(g, im, x, d25Y(y, groundZ(x, y) + h), s, i * 1.9, k * S.al); g.globalCompositeOperation = 'lighter'; e25Halo(g, '255,115,40', x, d25Y(y, groundZ(x, y) + h) - s * 0.5, s * 3.2, 0.42 * k * S.al); } } }
  // fireballs on the tower without 08f (Canvas 2D, low graphics)
  if (LIT25.on) lit25Line(null); for (const b of E25.BM) { const u = b.t / 0.9, Y = d25Y(b.y, b.z); if (u < 0.2) { g.globalCompositeOperation = 'lighter'; e25Halo(g, '255,236,190', b.x, Y, b.r * 2.2, (1 - u / 0.2) * SAVE.acc.flash); } g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 6; i++) { const a = b.v + i * 2.4, d = b.r * 0.62 * Math.sqrt(u) * (i ? 1 : 0), s = b.r * (0.42 + 0.5 * Math.sqrt(u)) * (1 - i * 0.05), st = Math.min(7, (u * 7 + (i & 1)) | 0); g.globalAlpha = Math.min(1, (1 - u) * 2.2); g.drawImage(fireSprite(st, i % FX.fireMask.length), b.x + Math.cos(a) * d - s, Y - b.r * 0.5 * u + Math.sin(a) * d - s, s * 2, s * 2); } }
  if (LIT25.on) lit25Depth(false); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; E25.gn = 0;
}
/* warning lamps turning on the hull corners and the mast; they run wild once it overheats or dies */
function e25Lamps(g, B, S) {
  const mad = Math.max(S.hot, S.surge, B.dead ? 1 : 0), sp = G.t * (mad > 0.1 ? 15 : B.tell > 0 || B.open > 0 ? 9 : 2.6), g0 = groundZ(B.x, B.y);
  for (const [f, r, z, w] of [[0, 77, 287, 0], [0, -77, 287, 0], [35, 25, 1253, 1], [65, 55, 1057, 1], [65, -55, 1057, 1], [93, 60, 512, 2], [93, -60, 512, 2], [-93, 60, 512, 2], [-93, -60, 512, 2]]) { if (w === 2 && mad < 0.1) continue; const b = Math.pow(Math.max(0, Math.sin(sp + z * 0.01 + r + f)), 3) * (w ? S.topA : S.lowA); if (b < 0.03) continue; const q = e25Pt(B, f, r, z), red = mad > 0.1 || z > 1200; e25Line(q.y + 12, q.z, g0); e25Halo(g, red ? '255,50,30' : '255,190,90', q.x, d25Y(q.y, q.z), 34 + 60 * mad, b); if (mad > 0.1) e25Halo(g, '255,220,200', q.x, d25Y(q.y, q.z), 12, b); }
}

/* ---------- per frame, cosmetic ---------- */
function e25Smoke(x, y, h, s, life, vh, al, c) { if (E25.SM.length > (fxOn() ? 150 : 50)) return; E25.SM.push({ x, y, h, s, life, vh, al, c, t: 0, a: Math.random() * TAU, w: rand(-0.6, 0.6), v: (Math.random() * 8) | 0, vx: rand(-9, 9), vy: rand(-6, 6) }); }
function e25Tick(B, dt) { // on its own random stream, so the 2.5D view never shifts the game's Math.random sequence
  if (!is25d() || !G.world) return; if (!E25.asked) e25Preload(); // the view may have been switched on mid-fight
  const mr = Math.random; Math.random = E25.rnd; try { e25Tick1(B, dt); } finally { Math.random = mr; }
}
function e25Dust(x, y, n, sp, s) { for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * TAU, v = sp * rand(0.7, 1.2); d25Puff(x + Math.cos(a) * 34, y + Math.sin(a) * 34, 8, Math.cos(a) * v, Math.sin(a) * v, s * rand(0.7, 1.3), rand(0.7, 1.3), 0.26); } }
function e25Tick1(B, dt) {
  const S = e25St(B), hi = fxOn() ? 1 : 0.4;
  for (let i = E25.SM.length - 1; i >= 0; i--) { const q = E25.SM[i]; q.t += dt; if (q.t >= q.life) { E25.SM.splice(i, 1); continue; } q.x += (q.vx + G.wind.x * 0.9) * dt; q.y += (q.vy + G.wind.y * 0.9) * dt; q.h += q.vh * dt; q.vh *= Math.exp(-0.35 * dt); }
  for (let i = E25.SC.length - 1; i >= 0; i--) if ((E25.SC[i].t += dt) > E25.SC[i].life) E25.SC.splice(i, 1); for (let i = E25.BM.length - 1; i >= 0; i--) if ((E25.BM[i].t += dt) > 0.9) E25.BM.splice(i, 1);
  D25.DEB.length && !(G.colossi || []).some(o => o.kind === 'worm') && d25Debris(dt);
  if (S.w !== G.world) { S.w = G.world; E25.SM.length = E25.SC.length = E25.BM.length = 0; }
  S.kick = Math.max(0, S.kick - dt * 9); if (B.burst !== S.burst) { if (B.burst < S.burst) S.kick = 1; S.burst = B.burst; }
  if (B.gunDead && !S.gunGone) { S.gunGone = true; const x = B.x + Math.cos(B.ang) * 72, y = B.y + Math.sin(B.ang) * 72; for (let i = 0; i < 14; i++) d25Deb(x, y, groundZ(x, y) + 60, rand(-240, 240), rand(-240, 240), rand(150, 480), rand(4, 11), 3); }
  if (B.dead) { e25Death(B, S, dt, hi); return; }
  if (B.awake) S.wake = S.wake < 0 ? 0 : S.wake + dt;
  // the hull turns notch by notch
  const n = 24, d = angDiff(S.y / n * TAU, B.ang); if (S.yt < 1) S.yt = Math.min(1, S.yt + dt / 0.2); else if (Math.abs(d) > TAU / n * 0.56) { S.y0 = S.y; S.y = (S.y + Math.sign(d) + n) % n; S.yt = 0; S.vz -= 26; AU.play('heavyservo', 0, B.x, B.y); }
  S.a += angDiff(S.a, S.y / n * TAU) * (1 - Math.exp(-14 * dt));
  const R = 1 - Math.exp(-9 * dt), down = B.stag > 0 || B.kneel > 0, roar = B.phaseT > 0, ca = Math.cos(S.a), sa = Math.sin(S.a), g0 = groundZ(B.x, B.y);
  if (B.phase > S.ph) { S.ph = B.phase; S.surge = 1; S.vz += 180; S.jvx += rand(-0.3, 0.3); e25Dust(B.x, B.y, Math.round(26 * hi), 380, 34); for (let i = 0; i < 16 * hi; i++) { const z = rand(250, 1200), a = Math.random() * TAU; d25Deb(B.x + Math.cos(a) * 70, B.y + Math.sin(a) * 70, g0 + z, Math.cos(a) * 160, Math.sin(a) * 160, rand(0, 260), rand(3, 8), 2.6, i % 2 ? 2 : 0); } }
  S.surge = Math.max(0, S.surge - dt * (roar ? 0.25 : 0.7)); S.hot += ((B.hot || 0) - S.hot) * R; S.burn += (B.phase - S.burn) * (1 - Math.exp(-1.6 * dt)); S.fr += ((B.brittle > 0 ? 1 : 0) - S.fr) * (1 - Math.exp(-(B.brittle > 0 ? 7 : 1.5) * dt));
  // it rears up and comes down with all its weight
  const ru0 = S.ru; S.ru = B.rearUp || 0; if (ru0 > 0.25 && S.ru < ru0 - 0.02 && S.ru < 0.05 && !roar) { // the blow
    S.vz -= 420; S.jvx += ca * 0.75; S.jvy += sa * 0.75; const x = B.x + ca * 62, y = B.y + sa * 62; for (let k = 0; k < 2; k++) e25Dust(x, y, Math.round((k ? 22 : 34) * hi), k ? 230 : 480, k ? 46 : 32);
    for (let i = 0; i < 26 * hi; i++) { const a = Math.random() * TAU, v = rand(90, 340); d25Deb(x + Math.cos(a) * 50, y + Math.sin(a) * 40, g0 + 8, Math.cos(a) * v, Math.sin(a) * v, rand(200, 620), rand(5, 17), 3); } dirBlast(x, y, 150); for (let i = 0; i < 6 * hi; i++) e25Smoke(B.x + rand(-60, 60), B.y + rand(-40, 40), g0 + rand(230, 900), rand(22, 40), rand(1, 1.8), rand(20, 60), 0.4, '#6a645c'); }
  // on its knees
  const kn0 = S.kn; S.kn += ((down ? 1 : 0) - S.kn) * (1 - Math.exp(-(down ? 7 : 3) * dt)); if (down && kn0 < 0.7 && S.kn >= 0.7) { S.jvx += ca * 0.4; S.jvy += sa * 0.4; e25Dust(B.x, B.y, Math.round(34 * hi), 420, 38); G.shake = Math.max(G.shake, 9); AU.play('heavy', 0, B.x, B.y); for (let i = 0; i < 12 * hi; i++) { const a = i / 12 * TAU; e25Smoke(B.x + Math.cos(a) * 80, B.y + Math.sin(a) * 70, g0 + rand(30, 90), rand(30, 50), rand(1.2, 2.2), rand(30, 80), 0.45, '#c8c2b8'); } }
  // legs that are gone trail behind, stretched out
  let bx = 0, by = 0, nb = 0; for (let i = 0; i < 4; i++) { if (!(B.legBroke && B.legBroke[i])) { S.bk[i] = 0; S.drag[i] = null; continue; } const f = B.feet[i], ox = f.x - B.x, oy = f.y - B.y, l = Math.hypot(ox, oy) || 1; nb++; bx += ox / l; by += oy / l;
    const D = S.drag[i] || (S.drag[i] = { x: f.x, y: f.y, t: 0 }), tx = f.x + ox / l * 225, ty = f.y + oy / l * 225, q = 1 - Math.exp(-4 * dt), mv = Math.hypot(tx - D.x, ty - D.y) * q; D.x += (tx - D.x) * q; D.y += (ty - D.y) * q;
    if (!S.bk[i]) { S.vz -= 260; S.jvx += ox / l * 0.6; S.jvy += oy / l * 0.6; const L = B.legs[i]; for (let k = 0; k < 18 * hi; k++) d25Deb(L.x + rand(-20, 20), L.y + rand(-20, 20), g0 + rand(120, 230), rand(-260, 260), rand(-260, 260), rand(60, 420), rand(4, 12), 3, k % 3 ? 0 : 2); }
    S.bk[i] = Math.min(1, S.bk[i] + dt / 0.55); if (mv > 0.12 && Math.random() < dt * 30 * hi) d25Deb(D.x, D.y, groundZ(D.x, D.y) + 5, rand(-110, 110), rand(-110, 110), rand(60, 190), rand(3, 5), 0.7, 2); // it scrapes along
    D.t -= dt; if (D.t <= 0) { D.t = rand(0.25, 0.9); const L = e25Leg(B, i), x = L.kx, y = L.ky, z = L.kz; for (let k = 0; k < 7 * hi; k++) d25Deb(x, y, z, rand(-150, 150), rand(-60, 150), rand(-30, 220), rand(2.5, 5), 0.9, 2); e25Smoke(x, y, z, rand(12, 22), rand(1, 1.8), rand(40, 80), 0.4, '#35322f'); } }
  // the furnace draws breath for the beam, then burns
  S.bon += ((B.beamOn ? 1 : 0) - S.bon) * (1 - Math.exp(-(B.beamOn ? 26 : 11) * dt)); if (S.bon < 0.004) S.bon = 0; S.btl = B.beamTell > 0 ? 1 - B.beamTell : Math.max(0, S.btl - dt * 6);
  if (B.beamOn && !S.bw) { const l = 0.35; S.jvx -= Math.cos(B.beamA) * l; S.jvy -= Math.sin(B.beamA) * l; } S.bw = B.beamOn;
  if (B.beamOn) { const e = e25BeamEnd(B); if (Math.hypot(e.x - S.scx, e.y - S.scy) > 15) { S.scx = e.x; S.scy = e.y; if (E25.SC.length > (hi === 1 ? 90 : 36)) E25.SC.shift(); E25.SC.push({ x: e.x + rand(-5, 5), y: e.y + rand(-5, 5), z: groundZ(e.x, e.y), s: rand(24, 34), v: (Math.random() * 3) | 0, t: 0, hot: rand(2.2, 3.6), life: 11 }); }
    if (Math.random() < dt * 34 * hi) d25Deb(e.x, e.y, e.z + 8, rand(-190, 190), rand(-190, 190), rand(140, 430), rand(3, 7), 1.3, 2); if (Math.random() < dt * 16 * hi) e25Smoke(e.x + rand(-20, 20), e.y + rand(-14, 14), e.z + 30, rand(20, 38), rand(1.4, 2.4), rand(70, 140), 0.45, '#4a4440'); }
  // each lob kicks the tower the other way and blows a ring of smoke out of the chimney
  for (let i = 0; i < 3; i++) { const c = B.chT ? B.chT[i] : 0; if (c > S.chl[i]) { S.mz[i] = 1; const q = e25Pt(B, ...E25.CH[i]), x = q.x, y = q.y, z = q.z; S.jvx += (B.x - x) * 0.006; S.jvy += (B.y - y) * 0.004; S.vz -= 26; for (let k = 0; k < 6 * hi; k++) e25Smoke(x + rand(-12, 12), y, z + 10, rand(26, 46), rand(1.6, 2.8), rand(90, 260), 0.55, k % 2 ? '#5a534c' : '#3b3734'); for (let k = 0; k < 6 * hi; k++) d25Deb(x, y, z, rand(-130, 130), rand(-130, 130), rand(160, 460), rand(3, 6), 1.6, 2); } S.chl[i] = c; S.mz[i] = Math.max(0, S.mz[i] - dt * 4.5); }
  // weight: it sinks onto the standing legs while a pair swings, and every footfall jolts it
  let lift = 0, mx = 0, my = 0, c = 0; for (let i = 0; i < 4; i++) { const f = B.feet[i]; if (f.t > 0) { lift += B.lift[i]; S.up[i] = 1; } else { if (S.up[i]) { S.up[i] = 0; S.vz -= 60; S.jvx += (f.x - B.x) * 0.0011; S.jvy += (f.y - B.y) * 0.0011; e25Dust(f.x, f.y, Math.round(16 * hi), 210, 24); for (let k = 0; k < 5 * hi; k++) d25Deb(f.x + rand(-30, 30), f.y + rand(-24, 24), groundZ(f.x, f.y) + 6, rand(-120, 120), rand(-120, 120), rand(120, 320), rand(3, 9), 2); } if (B.legBroke && B.legBroke[i]) continue; const h = foundryFootHome(B, i); mx += f.x - h.x; my += f.y - h.y; c++; } }
  const e = 1 - Math.exp(-3 * dt), q = S.ru * (1 - S.kn); S.sx += ((c ? mx / c * 0.18 : 0) - S.sx) * e; S.sy += ((c ? my / c * 0.18 : 0) - S.sy) * e;
  const to = -lift * 8 + Math.sin(B.t * 1.3) * 2.5 - (S.op > 0 ? 16 : 0) + q * 66 - nb * 13 - S.kn * 78; S.vz += ((to - S.dz) * 90 - S.vz * (down ? 8 : 11)) * dt; S.dz = Math.max(-150, S.dz + S.vz * dt);
  const lx = -ca * E25.REAR * q + ca * 0.13 * S.kn + bx * 0.045, ly = -sa * E25.REAR * q + sa * 0.13 * S.kn + by * 0.045, h1 = 1 - Math.exp(-(q > 0 ? 24 : 9) * dt); S.hx += (lx - S.hx) * h1; S.hy += (ly - S.hy) * h1;
  S.jvx += (-S.jx * 46 - S.jvx * 3.4) * dt; S.jvy += (-S.jy * 46 - S.jvy * 3.4) * dt; S.jx = clamp(S.jx + S.jvx * dt, -0.16, 0.16); S.jy = clamp(S.jy + S.jvy * dt, -0.16, 0.16); // the tower on its spring
  const bl = (S.bon * 0.05 - S.btl * 0.03), sh = (S.btl * S.btl * 0.004 + S.surge * 0.006 + S.bon * 0.003); S.tx = clamp(S.hx * 0.75 + S.jx + ca * bl + Math.sin(B.t * 61) * sh, -0.4, 0.4); S.ty = clamp(S.hy * 0.75 + S.jy + sa * bl + Math.sin(B.t * 53) * sh, -0.4, 0.4);
  const was = S.op; S.op = B.open > 0 || down ? Math.min(1, S.op + dt * 5) : Math.max(0, S.op - dt * 3);
  if (S.op > 0.5 && was <= 0.5) { S.vz -= 70; for (let k = -1; k <= 1; k++) { const a = B.ang + k * Math.PI / 2, x = B.x + Math.cos(a) * 95, y = B.y + Math.sin(a) * 95; e25Dust(x, y, Math.round(9 * hi), 150, 20); for (let i = 0; i < 4 * hi; i++) e25Smoke(x, y, groundZ(x, y) + 60, rand(22, 36), rand(1, 1.8), rand(40, 90), 0.35, '#b9b4ac'); } } // the ramps slam down in steam
  // chimneys: a slow black column, faster when it is working
  S.smk -= dt * hi * (B.awake ? B.open > 0 || B.tell > 0 || S.bon > 0 || S.btl > 0 ? 2.2 : 1.1 + 0.4 * S.burn : 0.6);
  if (S.smk <= 0) { S.smk = 0.16; const k = (Math.random() * 3) | 0, q = e25Pt(B, ...E25.CH[k]); e25Smoke(q.x, q.y, q.z, rand(34, 52), rand(3, 4.6), rand(110, 170), 0.5, k ? '#4a4642' : '#35322f'); }
  if (B.gunDead && Math.random() < dt * 7 * hi) e25Smoke(B.x + Math.cos(B.ang) * 60, B.y + Math.sin(B.ang) * 60, groundZ(B.x, B.y) + 110, rand(12, 20), rand(1.2, 2), rand(50, 90), 0.45, '#35322f');
  const hurt = 1 - B.hp / B.max; if (hurt > 0.5 && Math.random() < dt * (hurt - 0.4) * 16 * hi) { const a = Math.random() * TAU, z = rand(220, 900); e25Smoke(B.x + Math.cos(a) * 60, B.y + Math.sin(a) * 50, groundZ(B.x, B.y) + z, rand(20, 40), rand(1.4, 2.4), rand(70, 130), 0.5, '#2c2927'); if (Math.random() < 0.4) d25Deb(B.x + Math.cos(a) * 60, B.y + Math.sin(a) * 60, groundZ(B.x, B.y) + z, rand(-60, 60), rand(-20, 60), rand(-20, 90), rand(3, 5), 2, 2); } // below half it burns
  if (S.hot > 0.2 && Math.random() < dt * 26 * S.hot * hi) { const a = Math.random() * TAU, q = e25Pt(B, Math.cos(a) * 80, Math.sin(a) * 76, rand(230, 1150)); d25Deb(q.x, q.y, q.z, Math.cos(a) * 60 + G.wind.x, rand(0, 70), rand(-30, 200), rand(3, 6), rand(1, 2), 2); } // embers off the seams
}
/* the end, in three acts: the furnace runs away while blasts climb the tower (it goes down on its belly), the tower tears loose and keels
   over away from the soldier, and the wreck goes on cooking off for a while. [time, height, size] of the climbing blasts */
const E25DB = [[0.12, 300, 60], [0.34, 470, 70], [0.54, 600, 78], [0.7, 420, 60], [0.82, 760, 84], [0.96, 900, 88], [1.08, 1040, 92], [1.2, 1180, 96], [1.35, 330, 170], [1.75, 760, 90], [2.2, 1000, 90], [2.6, 520, 100]];
const E25DW = [[0, 0, 190], [0.06, 330, 150], [0.14, 640, 160], [0.24, 930, 150], [0.9, 210, 90], [1.7, 760, 110], [2.6, 0, 120], [4.1, 480, 90], [6.2, 880, 80], [9, 300, 70]]; // [seconds after it hits the ground, how far along the wreck, size]
function e25Death(B, S, dt, hi) {
  const t = B.deadT, g = groundZ(B.x, B.y), p = G.player, over = t < E25.HIT ? 1 : 0;
  if (!S.fell) { S.fell = 1; S.dir = p.x > B.x ? -1 : 1; if (S.y0 !== S.y) S.yt = 1; S.dz0 = S.dz; S.bon = S.btl = 0; S.h0x = S.hx; S.h0y = S.hy; } // it falls away from the soldier
  S.ru = Math.max(0, S.ru - dt * 3); S.kn = Math.max(0, S.kn - dt * 2); S.burn += (3 - S.burn) * dt * 2; S.fr *= Math.exp(-3 * dt); for (let i = 0; i < 3; i++) S.mz[i] = Math.max(0, S.mz[i] - dt * 4);
  const u = e25Ease(t / 0.8); S.hx = S.h0x * (1 - u); S.hy = S.h0y * (1 - u); // rocks harder and harder until it goes
  const r = clamp(t / E25.FALL, 0, 1), rock = over * r * r; S.tx = Math.sin(t * 9.5) * 0.045 * rock * (t < E25.FALL ? 1 : 0) - S.dir * 0.05 * e25Ease((t - 0.7) / 0.6) * (t < E25.FALL ? 1 : 0); S.ty = Math.sin(t * 57) * 0.008 * rock;
  S.dz = S.dz0 + (-190 - S.dz0) * (0.45 * e25Ease(t / 0.4) + 0.55 * e25Ease((t - 0.62) / 0.33));
  while (S.bi < E25DB.length && t >= E25DB[S.bi][0]) { const [, z, q] = E25DB[S.bi++], a = S.bi * 2.4, f = t > E25.FALL ? e25Tilt(B) : 0, x = B.x + S.dir * Math.sin(f) * (z - 320) + Math.cos(a) * 55, y = B.y + 40 + Math.sin(a) * 26, h = g + (f ? 320 + S.dz + Math.cos(f) * (z - 320) : z + S.dz);
    e25Boom(x, y, h, q); S.jvx = 0; G.shake = Math.max(G.shake, q > 120 ? 20 : 7); AU.play(q > 120 ? 'bigboom' : 'boom', 0, x, y); if (q > 120) dirBlast(x, y, 200);
    for (let k = 0; k < (q > 120 ? 30 : 9) * hi; k++) { const v = Math.random() * TAU; d25Deb(x, y, h, Math.cos(v) * rand(60, 300), Math.sin(v) * rand(40, 260), rand(0, 420), rand(4, 15), 3.4, k % 3 === 0 ? 2 : 0); } }
  if (t > 0.9 && S.fell < 2) { S.fell = 2; e25Dust(B.x, B.y, Math.round(40 * hi), 470, 42); d25Crack(B.x, B.y, 220, 0.6); G.shake = Math.max(G.shake, 16); AU.play('bigboom', 0, B.x, B.y); } // the hull drops to the ground
  if (over && Math.random() < dt * 40 * hi) { const th = e25Tilt(B), z = rand(300, 1300), x = B.x + S.dir * Math.sin(th) * (z - 320) + rand(-50, 50), h = g + 130 + Math.cos(th) * (z - 320); e25Smoke(x, B.y + rand(-30, 40), h, rand(24, 50), rand(1.4, 2.4), rand(20, 80), 0.5, '#3a3633'); d25Deb(x, B.y + rand(-40, 40), h, S.dir * rand(0, 160), rand(-60, 60), rand(-60, 120), rand(3, 9), 3, Math.random() < 0.5 ? 2 : 0); }
  if (t >= E25.HIT && !S.hit) { S.hit = true; S.wi = 0; const n = 9;
    for (let i = 0; i < n; i++) { const x = B.x + S.dir * (70 + i * 115), y = B.y + 26; e25Dust(x, y + 20, Math.round(12 * hi), 380, 44); for (let k = 0; k < 6 * hi; k++) d25Deb(x + rand(-50, 50), y + rand(-40, 40), g + 40, rand(-260, 260), rand(-260, 260), rand(200, 760), rand(5, 20), 3.4); for (let k = 0; k < 4 * hi; k++) e25Smoke(x + rand(-50, 50), y + rand(-30, 50), g + rand(20, 120), rand(60, 110), rand(1.8, 3.2), rand(20, 70), 0.55, '#5a544e'); }
    d25Crack(B.x + S.dir * 560, B.y + 26, 320, 0.7); addLight(B.x + S.dir * 500, B.y, 600, '255,150,70', 0.5, 0.8, true); G.shake = Math.max(G.shake, 26); AU.play('bigboom', 0, B.x + S.dir * 400, B.y); AU.play('heavy', 0, B.x, B.y); dirBlast(B.x + S.dir * 400, B.y, 260); }
  if (S.hit) while (S.wi < E25DW.length && t - E25.HIT >= E25DW[S.wi][0]) { const [, d, q] = E25DW[S.wi++], x = B.x + S.dir * d, y = B.y + 30, z = groundZ(x, y) + 40; e25Boom(x, y, z, q); G.shake = Math.max(G.shake, clamp(q / 9, 4, 18) * clamp(1.3 - Math.hypot(p.x - x, p.y - y) / 1000, 0.2, 1)); AU.play(q > 120 ? 'bigboom' : 'boom', 0, x, y); for (let k = 0; k < q / 8 * hi; k++) d25Deb(x, y, z, rand(-240, 240), rand(-200, 240), rand(160, 560), rand(4, 13), 3, k % 2 ? 2 : 0); }
  if (t > E25.HIT && t < 26 && Math.random() < dt * 12 * hi * (1 - t / 30)) { const z = Math.random() < 0.4 ? 0 : rand(60, 1000); e25Smoke(B.x + S.dir * z, B.y + rand(0, 40), g + 90, rand(26, 46), rand(2.4, 4), rand(60, 110), 0.5, '#2f2c2a'); }
}
