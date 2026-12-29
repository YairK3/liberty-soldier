/* Ambient life and small movement in the 2.5D view: harmless animals, birds, tracks in the ground, loose leaves and flakes, gusts that travel
   (docs/aaa/life25.md). Looks only: nothing here can be hit, aimed at, seen on the map or felt by the game, and its random numbers are its own
   (LF25.rnd), so the game's Math.random never shifts. Runs from draw() on the game clock; the top-down view never calls it.

   Hooks: life25Ground (t25Live: moves everything, draws tracks, drift, shadows), life25Queue (t25Queue: what stands), life25Air (09-render, over the
   units: birds, jellies, puffs, the great shadow), life25Glow (t25Glow), life25Track (addScar: prints are drawn here instead of baked, so they
   can fill in), life25Lean / life25Sway (hv25Lean, t25Tree: the wind). Art: tools/bake/p25/life.js and tools/bake/life25.py. */
const LF25 = {
  off: false, w: null, t: -1, dt: 0, rnd: Math.random, biome: '', ok: false,
  A: [], F: [], FL: null, J: [], B: [], T: [], ti: 0, S: [], sn: 0, P: new Float32Array(3 * 40), pn: 0,  // animals, birds, their flock, jellies, bits, tracks, frights of this frame, what bends plants
  BK: 0.72, NA: 24, NF: 14, NJ: 3, NB: 40, NT: 700,
  dx: 0, dy: 0, wx: 1, wy: 0, wv: 200, fp: 0, nextA: 0, nextF: 6, nextG: 40, big: null, lv: null, nextL: 6, ammo: -1, z: 0, stepT: 0, N: null,
  KIND: { // k size, v run, near = how close is too close, hop = seconds a leap takes, up = its height, herd = how many together
    hare: { n: 'life-hare', k: 0.98, v: 215, near: 135, hop: 0.34, up: 9, herd: [2, 4], print: 4 },
    hopper: { n: 'life-hopper', k: 0.95, v: 190, near: 140, hop: 0.3, up: 12, herd: [3, 5], print: 4 },
    beetle: { n: 'life-beetle', k: 0.85, v: 125, near: 95, hop: 0, up: 0, herd: [5, 9], print: 5 },
    moth: { n: 'life-moth', k: 1.25, v: 60, near: 70, lift: 6, fly: 20, herd: [6, 10] },
    embermoth: { n: 'life-embermoth', k: 1.25, v: 60, near: 70, lift: 6, fly: 22, herd: [6, 10] },
    dragonfly: { n: 'life-dragonfly', k: 1.1, v: 150, near: 60, lift: 6, fly: 15, herd: [3, 5] },
  },
  SET: { ash: ['beetle', 'embermoth'], hive: ['hopper', 'moth', 'dragonfly'], frost: ['hare'] }, BIRD: { ash: 'life-kite', hive: 'life-glide', frost: 'life-tern' },
};
const life25On = () => V25.on && !LF25.off && LF25.ok;
for (let i = 0; i < LF25.NA; i++) LF25.A.push({ on: false, kind: '', K: null, x: 0, y: 0, z: 0, gz: 0, a: 0, st: 0, t: 0, ph: 0, hx: 0, hy: 0, rk: null, fa: 0, gone: 0, px: 0, py: 0, sd: 1, pose: 0 });
for (let i = 0; i < LF25.NF; i++) LF25.F.push({ on: false, x: 0, y: 0, z: 0, gz: 0, vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: 0, a: 0, ph: 0, st: 0, t: 0, fa: 0, pose: 0, free: 0 });
for (let i = 0; i < LF25.NJ; i++) LF25.J.push({ on: false, x: 0, y: 0, z: 0, gz: 0, ph: 0, k: 1, fa: 0, dir: 1 });
for (let i = 0; i < LF25.NB; i++) LF25.B.push({ on: false, kind: 0, x: 0, y: 0, z: 0, gz: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 1, v: 0, ph: 0, a: 1 });
for (let i = 0; i < LF25.NT; i++) LF25.T.push({ x: 0, y: 0, z: 0, k: 0, c: 0, s: 1, t: -1e9, a: 1 });
for (let i = 0; i < 8; i++) LF25.S.push({ x: 0, y: 0, r: 0 });

(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'life25', files: (b, w) => {
  if (!V25.on || !LF25.SET[b]) return []; const L = ['p25/life-prints-' + b, 'p25/life-bits-' + b, 'p25/life-shadow'];
  if (w && w.main === 'boss') return L; // the animals have fled from a boss, and its sheets need the room (tests/art25.mjs, mission 11)
  for (const n of LF25.SET[b].map(k => LF25.KIND[k].n).concat(LF25.BIRD[b])) { const A = PL25.at[n]; if (A) for (const l in A.f) L.push(A.f[l]); }
  if (b === 'frost') L.push('p25/life-jelly', 'p25/life-jelly-g'); { const A = PL25.at['life-whale']; if (A) for (const l in A.f) L.push(A.f[l]); } return L; } });
if (V25.on) pl25Shadows('life25Crit');

/* ---------- the wind: patches of stronger air that travel over the land with it ---------- */
function life25Gust(x, y) { // 0 calm .. 1 (more in a storm)
  const N = LF25.N; if (!N) return 0; x = (x - LF25.dx) / 330; y = (y - LF25.dy) / 330; const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = i & 31, b = i + 1 & 31, c = (j & 31) << 5, d = (j + 1 & 31) << 5;
  const n = (N[a + c] * (1 - u) + N[b + c] * u) * (1 - v) + (N[a + d] * (1 - u) + N[b + d] * u) * v; return n < 0.48 ? 0 : Math.min(1, (n - 0.48) / 0.24) * (0.75 + 0.6 * (WX.gust || 0));
}
function life25Lean(o) { // sideways lean of a plant: the gust passing over it, its own flutter, whoever pushes through
  const t = G.t, g = life25Gust(o.x, o.y), s = LF25.wx * (0.03 + 0.34 * g) + (0.022 + 0.075 * g) * Math.sin(t * (1.7 + 0.8 * (o.ph % 1)) * (1 + 1.1 * (g > 0.3 ? 1 : 0)) + o.ph) + 0.012 * Math.sin(t * 5.3 + o.ph * 3);
  let to = 0; const P = LF25.P; for (let i = 0, n = LF25.pn * 3; i < n; i += 3) { const dx = o.x - P[i], R = P[i + 2] + o.r; if (dx > R || dx < -R) continue; const dy = o.y - P[i + 1], d = Math.sqrt(dx * dx + dy * dy); if (d < R) { const q = (dx < 0 ? -1 : 1) * 0.6 * (1 - d / R); if (Math.abs(q) > Math.abs(to)) to = q; } }
  o.sw += (to - o.sw) * (to ? 0.2 : 0.07); return -(s + o.sw);
}
function life25Sway(o) { // trees and dead wood: stiff, they creak
  if (!life25On()) return 0; if (o.lf === undefined) o.lf = /tree/.test(o.n || 'tree') ? (o.n === 'hv-tree' ? 1.3 : 0.8) : 0; if (!o.lf) return 0;
  const g = life25Gust(o.x, o.y); o.lg = (o.lg || 0) + (g - (o.lg || 0)) * 0.05; return -o.lf * (LF25.wx * 0.055 * o.lg + (0.006 + 0.016 * o.lg) * Math.sin(G.t * 1.5 + o.x * 0.05));
}

/* ---------- tracks ---------- */
const LF25_PR = [[0, 13], [1, 24], [2, 25], [3, 9], [4, 12], [5, 9]]; // row in the sheet, half its size on the ground
function life25Print(kind, x, y, ang, k, a) {
  const L = LF25, q = L.T[L.ti]; L.ti = (L.ti + 1) % L.NT; q.x = x; q.y = y; q.z = t25At(G.world, x, y) * T25R.K; q.k = LF25_PR[kind][0]; q.c = ((Math.round(ang / TAU * 16) % 16) + 16) % 16; q.s = LF25_PR[kind][1] * (k || 1); q.a = a || 1; q.t = G.t;
}
function life25Track(s) { // addScar: true = drawn here
  if (!life25On() || LF25.w !== G.world || (s.k !== 5 && s.k !== 8 && s.k !== 9)) return false;
  if (s.k === 5) { life25Print(0, s.x, s.y, s.rot, Math.sqrt(s.r / 5), 1); const p = G.player; if (p.sprint) life25Puff(s.x, s.y, 2, 5, 13, 0.4); }
  else if (s.k === 8) { life25Print(2, s.x, s.y, s.rot, 1.15, 1); for (let i = 0; i < 4; i++) life25Puff(s.x + life25R(-12, 12), s.y + life25R(-9, 9), 26, 9, 24, 0.5); }
  else life25Print(3, s.x, s.y, s.rot, 1, 0.8);
  return true;
}

/* ---------- small helpers ---------- */
const life25R = (a, b) => a + (b - a) * LF25.rnd();
function life25Bit(kind) { const L = LF25.B; for (let i = 0; i < L.length; i++) if (!L[i].on) { const q = L[i]; q.on = true; q.kind = kind; q.t = 0; q.z = q.vx = q.vy = q.vz = 0; q.ph = life25R(0, 8); return q; } return null; }
function life25Puff(x, y, v, s0, s1, a) { const q = life25Bit(0); if (!q) return; const d = life25R(0, TAU); q.x = x; q.y = y; q.gz = t25At(G.world, x, y); q.z = 2; q.vx = Math.cos(d) * v; q.vy = Math.sin(d) * v; q.vz = life25R(6, 14); q.life = life25R(0.5, 0.85); q.s0 = s0; q.s1 = s1; q.a = a; q.v = (LF25.rnd() * 4) | 0; }
function life25Fright(x, y, r) { const L = LF25; if (L.sn < L.S.length) { const q = L.S[L.sn++]; q.x = x; q.y = y; q.r = r; } }
function life25Clear(w, x, y) { // a place an animal may stand
  if (x < 60 || y < 60 || x > w.W - 60 || y > w.H - 60 || rockHit(x, y, 10)) return false;
  for (const n of w.nests) if (d2(n.x, n.y, x, y) < (n.creepR * 1.3) ** 2) return false; for (const q of w.pools) if (d2(q.x, q.y, x, y) < (q.r * 1.5) ** 2) return false; for (const q of w.maws) if (d2(q.x, q.y, x, y) < (q.r * 2.2) ** 2) return false;
  for (const q of w.outposts || []) if (d2(q.x, q.y, x, y) < 90000) return false; const t = terrAt(x, y); if (t && t.k !== 'snow') return false;
  for (const a of G.aliens) if (d2(a.x, a.y, x, y) < 48400) return false; return true;
}
function life25Spot(w, out, lo, hi) { // just out of sight, or at arrival anywhere not too near
  for (let i = 0; i < 12; i++) { const a = life25R(0, TAU), d = life25R(lo, hi), x = G.cam.x + Math.cos(a) * d, y = G.cam.y + Math.sin(a) * d; if (!out && inView(x, y, 40)) continue; if (life25Clear(w, x, y)) { LF25.sx = x; LF25.sy = y; return true; } } return false;
}

/* ---------- a new mission ---------- */
function life25Start(w) {
  const L = LF25, b = w.pal.deco; L.w = w; L.biome = b; L.rnd = mulberry32(((w.level | 0) * 7919) ^ 0x11fe25); for (const l of [L.A, L.F, L.J, L.B]) for (const q of l) q.on = false; for (const q of L.T) q.t = -1e9;
  L.t = G.t; L.FL = null; L.big = L.lv = null; L.nextL = 6; L.nextA = 0; L.nextF = 5; L.nextG = 30; L.ammo = -1; L.z = 0; L.fp = 0; L.first = 3; const a = w.windA || 0; L.wx = Math.cos(a); L.wy = Math.sin(a); L.dx = L.dy = 0;
  if (!L.N) { L.N = new Float32Array(1024); const r = mulberry32(77); for (let i = 0; i < 1024; i++) L.N[i] = r(); }
}
function life25Ready(w) { const b = w.pal.deco; return !!(LF25.SET[b] && PL25.ready && paintOn() && pimg('p25/life-prints-' + b) && pimg('p25/life-bits-' + b)); }

/* ---------- moving ---------- */
function life25Update(w) {
  const L = LF25; if (L.w !== w || G.t < L.t - 0.5) life25Start(w); const dt = L.dt = clamp(G.t - L.t, 0, 0.1); L.t = G.t; if (!dt) return; const p = G.player;
  // wind: the direction and strength of G.wind, eased, and the drift the gust patches have made
  const gw = G.wind, m = Math.hypot(gw.x, gw.y) || 1, e = Math.min(1, dt * 0.8); L.wx += (gw.x / m - L.wx) * e; L.wy += (gw.y / m - L.wy) * e; L.wv = 170 + Math.min(200, m * 3); L.dx += L.wx * L.wv * dt; L.dy += L.wy * L.wv * dt; const gh = life25Gust(G.cam.x, G.cam.y); L.gh = gh; L.fp += dt * (3.5 + 9 * gh);
  // who bends plants, whose feet leave tracks
  let n = 0; const P = L.P, push = (x, y, r) => { if (n < 40) { P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = r; n++; } }; if (p && !p.dead && !(p.z > 12)) push(p.x, p.y, p.car || p.mech ? 40 : 15);
  for (const c of G.rovers || []) if (c !== p.car) push(c.x, c.y, 34); for (const c of G.walkers || []) if (c !== p.mech) push(c.x, c.y, 30);
  for (const a of G.aliens) { if (a.under || a.colo || a.emerge > 0 || a.h > 12 || a.d.fly || !inView(a.x, a.y, 80)) continue; push(a.x, a.y, a.r * 1.1 + 6);
    if (a.r >= 17) { if (a.lfX === undefined) { a.lfX = a.x; a.lfY = a.y; a.lfS = 1; } const dx = a.x - a.lfX, dy = a.y - a.lfY, q = dx * dx + dy * dy, s = a.r * 0.8; if (q > s * s) { if (q < s * s * 9) { const an = Math.atan2(dy, dx); a.lfS = -a.lfS; const x = a.x - Math.sin(an) * a.lfS * a.r * 0.6, y = a.y + Math.cos(an) * a.lfS * a.r * 0.6; life25Print(a.d.mach ? 2 : 1, x, y, an + a.lfS * 0.15, a.r / 24, 0.85); if (q > s * s * 1.3 || a.r > 28) life25Puff(x, y, 8, 5, a.r * 0.7, 0.35); } a.lfX = a.x; a.lfY = a.y; } } }
  L.pn = n;
  // what frightens: shots, blasts, a landing
  L.sn = 0; if (p) { const g = p.weapons && p.weapons[p.cur], am = g ? g.ammo + p.cur * 1e4 : -1; if (am < L.ammo && L.ammo - am < 50) life25Fright(p.x, p.y, gunSuppressed(g.def) ? 130 : 430); L.ammo = am;
    if (L.z > 6 && !(p.z > 1)) { for (let i = 0; i < 7; i++) life25Puff(p.x + life25R(-8, 8), p.y + life25R(-6, 6), 46, 7, 22, 0.55); life25Fright(p.x, p.y, 220); } L.z = p.z || 0; }
  for (const b of G.booms) if (b.t < 0.16 && inView(b.x, b.y, 500)) life25Fright(b.x, b.y, 200 + b.r * 2);
  if (w.main !== 'boss') { life25Herds(w, dt, p); life25Birds(w, dt, p); if (L.biome === 'frost') life25Jellies(w, dt); life25Great(w, dt); } life25Loose(w, dt); // no sheets for animals on a boss mission, see files() above
  if (L.big) { L.big.t += dt; L.big.x += L.big.vx * dt; L.big.y += L.big.vy * dt; if (L.big.t > L.big.life) L.big = null; }
  else if ((L.nextG -= dt) < 0) { L.nextG = life25R(70, 120); const a = life25R(-0.5, 0.5) + (L.rnd() < 0.5 ? 0 : Math.PI), v = 330, D = 1150; L.big = { t: 0, life: 2 * D / v, a, vx: Math.cos(a) * v, vy: Math.sin(a) * v, x: G.cam.x - Math.cos(a) * D + life25R(-120, 120), y: G.cam.y - Math.sin(a) * D + life25R(-120, 120) }; }
}
/* the great glider: only out over the strip beyond the border, along it, when the soldier is near enough to see it. The shadow above is the same animal, high up */
function life25Great(w, dt) {
  const L = LF25, q = L.lv; if (q) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; const u = (q.x - G.cam.x) * Math.sign(q.vx) + (q.y - G.cam.y) * Math.sign(q.vy); if (u > 1000 || q.t > 30) L.lv = null; return; }
  if ((L.nextL -= dt) > 0) return; L.nextL = 3; const x = G.cam.x, y = G.cam.y, D = [w.W - x, w.H - y, x, y]; let s = 0; for (let i = 1; i < 4; i++) if (D[i] < D[s]) s = i; if (D[s] > (s & 1 ? 230 : 330)) return; // east, south, west, north
  L.nextL = life25R(45, 80); const d = L.rnd() < 0.5 ? -1 : 1, v = 118, out = s === 1 ? 330 : s === 3 ? 130 : 240, ver = !(s & 1); // the border runs north-south
  L.lv = { t: 0, vx: ver ? 0 : d * v, vy: ver ? d * v : 0, x: ver ? (s === 0 ? w.W + out : -out) : x - d * 900, y: ver ? y - d * 900 : s === 1 ? w.H + out : -out, yaw: ver ? (d > 0 ? 1 : 3) : d > 0 ? 0 : 2, a: ver ? d * Math.PI / 2 : d > 0 ? 0 : Math.PI };
}
function life25GreatDraw(q, k) { // six poses a beat, two of them blended so that a slow wing doesn't step
  if (!pl25Ok('life-whale')) return; const f = q.t * 1.9 % 6, i = f | 0, u = f - i, z = 135 + 10 * Math.sin(q.t * 0.9); pl25Begin(q.x, q.y, z, 0); PL25.nh = false; PL25.ga = 0.25 + 0.5 * DN.dark; pl25Cell('life-whale', i * 4 + q.yaw, 0, 0, -95 * k, null, k); PL25.a = u; pl25Cell('life-whale', (i + 1) % 6 * 4 + q.yaw, 0, 0, -95 * k, null, k); pl25End();
}
function life25Herds(w, dt, p) {
  const L = LF25; let live = 0, free = 0; for (const c of L.A) if (c.on) live++; else free++;
  if ((L.nextA -= dt) < 0) { L.nextA = L.first > 0 ? 0 : life25R(4, 8); if (free && live < 16 && (G.aggroN || 0) < 9) { const S = L.SET[L.biome], kind = L.first > 0 ? S[L.first % S.length] : S[(L.rnd() * S.length) | 0]; life25Herd(w, kind, L.first > 0); } if (L.first > 0) L.first--; }
  for (const c of L.A) { if (!c.on) continue; const K = c.K; c.t -= dt;
    if (d2(c.x, c.y, G.cam.x, G.cam.y) > 1e6) { c.on = false; continue; }
    if (c.gone) { c.fa -= dt * 5; if (c.fa <= 0) c.on = false; continue; } if (c.fa < 1) c.fa = Math.min(1, c.fa + dt * 3);
    let fx = 0, fy = 0, hit = false; // away from what?
    if (p && !p.dead) { const R = p.car || p.mech ? 230 : p.sneak ? K.near * 0.5 : p.sprint ? K.near * 1.35 : K.near; if (d2(p.x, p.y, c.x, c.y) < R * R) { fx = c.x - p.x; fy = c.y - p.y; hit = true; } }
    if (!hit) for (let i = 0; i < L.sn; i++) { const q = L.S[i]; if (d2(q.x, q.y, c.x, c.y) < q.r * q.r) { fx = c.x - q.x; fy = c.y - q.y; hit = true; break; } }
    if (!hit && ((c.ph * 60 + G.t * 60) | 0) % 9 === 0) for (const a of G.aliens) if (d2(a.x, a.y, c.x, c.y) < 9000) { fx = c.x - a.x; fy = c.y - a.y; hit = true; break; }
    if (K.fly) { life25Fly(c, K, dt, hit, fx, fy); continue; }
    if (hit && c.st !== 2) { c.st = 2; c.wait = life25R(0, 0.16); c.away = Math.atan2(fy, fx) + life25R(-0.5, 0.5); c.rk = life25Refuge(w, c, fx, fy); c.run = 0; } // startled: under the nearest rock that isn't past the danger
    c.pose = 0; let v = 0, want = c.a;
    if (c.st === 2) { if ((c.wait -= dt) > 0) { c.z = 0; if (K.hop) c.pose = 0; } else { v = K.v; c.run += dt; if (c.rk) { const dx = c.rk.x - c.x, dy = c.rk.y - c.y, d = Math.hypot(dx, dy); want = Math.atan2(dy, dx) + (d > 160 ? Math.sin(c.run * 5 + c.ph * 9) * 0.35 : 0); if (d < c.rk.r * 0.95 + 9) { c.gone = 1; life25Puff(c.x, c.y, 14, 5, 15, 0.45); } } else { want = c.away + Math.sin(c.run * 5 + c.ph * 9) * 0.35; if (c.run > 3.2 && !hit) { if (!inView(c.x, c.y, 30)) c.on = false; else { c.st = 0; c.t = 2; c.hx = c.x; c.hy = c.y; } } } } }
    else if (c.t < 0) { const r = L.rnd(); if (c.st === 0 && r < 0.55) { c.st = 1; c.t = K.hop ? K.hop * (1 + (L.rnd() * 2 | 0)) : life25R(0.6, 1.6); const home = Math.atan2(c.hy - c.y, c.hx - c.x); c.away = d2(c.hx, c.hy, c.x, c.y) > 3600 ? home : life25R(0, TAU); } else { c.st = 0; c.t = life25R(0.8, 3.2); c.graze = L.rnd() < 0.6; } }
    if (c.st === 1) { v = K.v * (K.hop ? 0.36 : 0.3); want = c.away; } else if (c.st === 0) c.pose = c.graze ? 1 : 0;
    let da = ((want - c.a) % TAU + TAU * 1.5) % TAU - Math.PI; c.a += clamp(da, -9 * dt, 9 * dt) + (v ? 0 : 0);
    if (v > 0) { const nx = c.x + Math.cos(c.a) * v * dt, ny = c.y + Math.sin(c.a) * v * dt; c.x = nx; c.y = ny; if (!(c.rk && c.st === 2)) pushOut(c, 6);
      if (K.hop) { const h0 = c.hp; c.hp = (c.hp + dt / K.hop) % 1; c.z = Math.sin(c.hp * Math.PI) * K.up * (c.st === 2 ? 1 : 0.55); c.pose = c.hp < 0.14 ? 2 : c.hp < 0.8 ? 3 : 4; if (c.hp < h0) { life25Print(4, c.x, c.y, c.a, K.k, 0.8); if (c.st === 2) life25Puff(c.x, c.y, 10, 4, 13, L.biome === 'frost' ? 0.7 : 0.4); } }
      else { c.pose = ((c.ph += dt * v * 0.09) | 0) % 3; if (d2(c.x, c.y, c.px, c.py) > 260) { c.px = c.x; c.py = c.y; life25Print(5, c.x, c.y, c.a, 0.8, 0.6); } } }
    else c.z = Math.max(0, c.z - 40 * dt);
    const z = t25At(w, c.x, c.y); c.gz += clamp(z - c.gz, -160 * dt, 160 * dt); } // up a bank in a scramble, not at once
}
function life25Refuge(w, c, fx, fy) { let best = null, bd = 270000; for (const r of w.rocks) { if (r.r < 18) continue; const dx = r.x - c.x, dy = r.y - c.y, d = dx * dx + dy * dy; if (d < bd && dx * fx + dy * fy > -0.25 * Math.sqrt(d) * Math.hypot(fx, fy)) { bd = d; best = r; } } return best; }
function life25Herd(w, kind, first) {
  const L = LF25, K = L.KIND[kind]; let x, y; if (kind === 'dragonfly') { let b = null, bd = 9e5; for (const t of w.terr || []) if (t.k === 'water') { const d = d2(t.x, t.y, G.cam.x, G.cam.y); if (d < bd) { bd = d; b = t; } } if (!b) return; x = b.x; y = b.y; if (!first && inView(x, y, b.R)) return; }
  else { if (!life25Spot(w, first, first ? 190 : 430, first ? 420 : 780)) return; x = L.sx; y = L.sy; }
  let n = K.herd[0] + ((L.rnd() * (K.herd[1] - K.herd[0] + 1)) | 0); for (const c of L.A) { if (n <= 0) break; if (c.on) continue; n--; const a = life25R(0, TAU), d = K.fly ? life25R(5, 50) : life25R(12, 62); c.x = x + Math.cos(a) * d; c.y = y + Math.sin(a) * d; if (!K.fly && !life25Clear(w, c.x, c.y)) continue;
    c.on = true; c.kind = kind; c.K = K; c.hx = x; c.hy = y; c.a = life25R(0, TAU); c.st = 0; c.t = life25R(0.2, 2.5); c.ph = life25R(0, 6); c.hp = 0; c.z = 0; c.gz = t25At(w, c.x, c.y); c.rk = null; c.fa = first ? 1 : 0; c.gone = 0; c.graze = false; c.px = c.x; c.py = c.y; c.sp = life25R(0.8, 1.2); }
}
function life25Fly(c, K, dt, hit, fx, fy) { // moths wander round a point in a loose cloud; dragonflies stand in the air and dart
  const L = LF25, t = G.t * c.sp + c.ph * 7; let tx, ty, tz;
  if (hit && c.st !== 2) { c.st = 2; c.run = 1.6; const l = Math.hypot(fx, fy) || 1; c.vx = fx / l * 150 + life25R(-50, 50); c.vy = fy / l * 150 + life25R(-50, 50); }
  if (c.st === 2) { c.run -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += 26 * dt; c.a = Math.atan2(c.vy, c.vx); if (c.run < 0) { c.st = 0; c.hx = c.x + life25R(-30, 30); c.hy = c.y + life25R(-30, 30); } }
  else if (c.kind === 'dragonfly') { if (c.t < 0) { c.t = life25R(0.5, 1.7); const a = life25R(0, TAU), d = life25R(10, 90); c.wx = c.hx + Math.cos(a) * d; c.wy = c.hy + Math.sin(a) * d * 0.8; } if (c.wx === undefined) { c.wx = c.x; c.wy = c.y; } const dx = c.wx - c.x, dy = c.wy - c.y, d = Math.hypot(dx, dy); if (d > 3) { const v = Math.min(d * 6, 190); c.x += dx / d * v * dt; c.y += dy / d * v * dt; c.a = Math.atan2(dy, dx); } c.z += (K.fly + 4 * Math.sin(t * 2) - c.z) * dt * 4; }
  else { tx = c.hx + Math.sin(t * 0.7) * 34 + Math.sin(t * 1.9 + c.ph) * 13; ty = c.hy + Math.cos(t * 0.55 + c.ph) * 26 + Math.sin(t * 2.3) * 9; tz = K.fly + 11 * Math.sin(t * 1.3 + c.ph * 2) + 4 * Math.sin(t * 6); const dx = tx - c.x, dy = ty - c.y; if (dx * dx + dy * dy > 1) c.a = Math.atan2(dy, dx); c.x += dx * dt * 2.2; c.y += dy * dt * 2.2; c.z += (tz - c.z) * dt * 3; c.hx += L.wx * 5 * dt; c.hy += L.wy * 5 * dt; }
  c.gz = t25At(G.world, c.x, c.y); c.pose = c.kind === 'dragonfly' ? ((G.t * 26 + c.ph) & 1) : ((G.t * 11 * c.sp + c.ph) & 3);
}
/* a flock: at rest on the ground until somebody comes, or passing over in a loose wedge; a shot breaks it up and it finds itself again */
function life25Birds(w, dt, p) {
  const L = LF25, F = L.F; let f = L.FL;
  if (!f) { if ((L.nextF -= dt) > 0) return; const rest = L.rnd() < 0.55 && (G.aggroN || 0) < 7 && life25Spot(w, false, 420, 720), n = 7 + ((L.rnd() * (L.NF - 6)) | 0); let x, y, a;
    if (rest) { x = L.sx; y = L.sy; a = life25R(0, TAU); } else { a = life25R(0, TAU); x = G.cam.x - Math.cos(a) * 760; y = G.cam.y - Math.sin(a) * 760; }
    f = L.FL = { rest, x, y, a, t: 0, fear: 0, k: L.BIRD[L.biome], z: life25R(120, 175) };
    for (let i = 0; i < n && i < L.NF; i++) { const b = F[i]; b.on = true; b.st = rest ? 0 : 1; b.fa = rest ? 1 : 0; b.free = 0; b.t = life25R(0.3, 2); b.ph = life25R(0, 6); b.vz = 0; if (rest) { const q = life25R(0, TAU), d = life25R(8, 66); b.x = x + Math.cos(q) * d; b.y = y + Math.sin(q) * d; b.z = 0; b.a = life25R(0, TAU); if (rockHit(b.x, b.y, 6)) { b.on = false; continue; } b.gz = t25At(w, b.x, b.y); } else { const r = (i + 1) >> 1, s = i & 1 ? 1 : -1; b.ox = -r * 30 + life25R(-9, 9); b.oy = s * r * 25 + life25R(-8, 8); b.oz = life25R(-10, 10); b.x = x; b.y = y; b.z = f.z; b.x += Math.cos(a) * b.ox - Math.sin(a) * b.oy; b.y += Math.sin(a) * b.ox + Math.cos(a) * b.oy; b.vx = Math.cos(a) * 150; b.vy = Math.sin(a) * 150; b.a = a; } } }
  f.t += dt; let fx = 0, fy = 0, scare = false;
  if (f.rest && p && !p.dead && d2(p.x, p.y, f.x, f.y) < (p.sneak ? 95 : p.car || p.mech ? 300 : 195) ** 2) { scare = true; fx = p.x; fy = p.y; }
  for (let i = 0; i < L.sn && !scare; i++) { const q = L.S[i], R = q.r + (f.rest ? 60 : 120); if (d2(q.x, q.y, f.x, f.y) < R * R) { scare = true; fx = q.x; fy = q.y; } }
  if (f.rest && !scare) for (const a of G.aliens) if (d2(a.x, a.y, f.x, f.y) < 12000) { scare = true; fx = a.x; fy = a.y; break; }
  if (scare && f.rest) { f.rest = false; f.a = Math.atan2(f.y - fy, f.x - fx) + life25R(-0.4, 0.4); f.fear = 1.2; for (let i = 0; i < L.NF; i++) { const b = F[i]; if (!b.on) continue; b.st = 2; b.t = Math.hypot(b.x - fx, b.y - fy) * 0.0016 + life25R(0, 0.18); b.free = 1.7; const r = (i + 1) >> 1, s = i & 1 ? 1 : -1; b.ox = -r * 28 + life25R(-14, 14); b.oy = s * r * 24 + life25R(-12, 12); b.oz = life25R(-14, 14); } }
  else if (scare && f.fear <= 0) { f.fear = 2.6; f.a += life25R(-0.7, 0.7); for (const b of F) if (b.on && b.st === 1) { b.free = life25R(1.3, 2.6); const a = Math.atan2(b.y - fy, b.x - fx) + life25R(-0.9, 0.9), v = life25R(170, 250); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = life25R(-20, 70); } }
  if (f.fear > 0) f.fear -= dt; if (!f.rest) { const v = 140; f.x += Math.cos(f.a) * v * dt; f.y += Math.sin(f.a) * v * dt; f.a += Math.sin(f.t * 0.5) * 0.06 * dt; }
  let any = false; const ca = Math.cos(f.a), sa = Math.sin(f.a);
  for (const b of F) { if (!b.on) continue; any = true; if (b.fa < 1) b.fa = Math.min(1, b.fa + dt * 2);
    if (b.st === 0) { if ((b.t -= dt) < 0) { b.t = life25R(0.4, 2.2); b.pose = L.rnd() < 0.5 ? 7 : 6; if (L.rnd() < 0.3) b.a += life25R(-1, 1); } if (b.pose < 6) b.pose = 6; continue; }
    if (b.st === 2) { if ((b.t -= dt) > 0) { b.pose = 6; continue; } b.st = 1; const a = f.a + life25R(-0.8, 0.8); b.vx = Math.cos(a) * 110; b.vy = Math.sin(a) * 110; b.vz = 95; life25Puff(b.x, b.y, 16, 5, 14, 0.4); }
    const tx = f.x + ca * b.ox - sa * b.oy, ty = f.y + sa * b.ox + ca * b.oy; b.free -= dt; const pull = b.free > 0 ? 0.25 : 1.5; let vx = ca * 140 + (tx - b.x) * 0.9, vy = sa * 140 + (ty - b.y) * 0.9; const v = Math.hypot(vx, vy); if (v > 230) { vx *= 230 / v; vy *= 230 / v; }
    b.vx += (vx - b.vx) * Math.min(1, pull * dt); b.vy += (vy - b.vy) * Math.min(1, pull * dt); b.vz += ((f.z + b.oz - b.z) * 0.9 - b.vz) * Math.min(1, dt * (b.free > 0 ? 0.5 : 1.6)); b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(4, b.z + b.vz * dt); b.a = Math.atan2(b.vy, b.vx); b.gz += (t25At(w, clamp(b.x, 0, w.W), clamp(b.y, 0, w.H)) - b.gz) * Math.min(1, dt * 2);
    const glide = b.free <= 0 && b.vz < 12 && Math.sin(G.t * 0.7 + b.ph) > 0.35; if (glide) b.pose = 1; else { b.ph += dt * (b.vz > 25 || b.free > 0 ? 25 : 13); b.pose = (b.ph | 0) % 6; }
    if (d2(b.x, b.y, G.cam.x, G.cam.y) > 902500) b.on = false; }
  if (f.rest && d2(f.x, f.y, G.cam.x, G.cam.y) > 1.3e6) for (const b of F) b.on = false; if (!any) { L.FL = null; L.nextF = life25R(9, 22); }
}
function life25Jellies(w, dt) { // frost: glass jellies ride the wind high above the snow
  for (const j of LF25.J) { if (!j.on) { if (LF25.rnd() < dt * 0.12) { const s = LF25.rnd() < 0.5 ? -1 : 1; j.on = true; j.dir = -s; j.x = G.cam.x + s * life25R(560, 640); j.y = G.cam.y + life25R(-240, 200); j.z = life25R(115, 190); j.ph = life25R(0, 8); j.k = life25R(0.75, 1.25); j.gz = t25At(w, clamp(j.x, 0, w.W), clamp(j.y, 0, w.H)); } continue; }
    const s = Math.sin(j.ph / 8 * TAU); j.ph = (j.ph + dt * 4.2) % 8; j.x += (j.dir * 17 + LF25.wx * 9 + 16 * j.dir * Math.max(0, s)) * dt; j.y += LF25.wy * 7 * dt; j.z += (s * 7) * dt; const p = G.player, dx = j.x - p.x, dy = (j.y - p.y) * V25.KY - (j.z + j.gz) * V25.KZ + groundZ(p.x, p.y) * V25.KZ, near = dx * dx + (dy + 25) ** 2 < 95 * 95; j.fa += ((near ? 0.16 : 1) - j.fa) * Math.min(1, dt * 3); if (Math.abs(j.x - G.cam.x) > 760 || Math.abs(j.y - G.cam.y) > 700) { j.on = false; j.fa = 0; } }
}
function life25Loose(w, dt) { // leaves, flakes and drift: they lie, a gust takes them along
  const L = LF25, hw = (viewRight - viewLeft) / 2, hh = (gndBottom - gndTop) / 2; let leaves = 0, drift = 0;
  for (const q of L.B) { if (!q.on) continue; q.t += dt;
    if (q.kind === 0) { q.x += (q.vx + L.wx * 14) * dt; q.y += (q.vy + L.wy * 14) * dt; q.vx *= 1 - 2.2 * dt; q.vy *= 1 - 2.2 * dt; q.z += q.vz * dt; if (q.t > q.life) q.on = false; continue; }
    if (q.kind === 2) { drift++; const g = life25Gust(q.x, q.y); q.x += L.wx * L.wv * 1.02 * dt; q.y += L.wy * L.wv * 1.02 * dt; q.a += (Math.min(1, g * 1.4) - q.a) * Math.min(1, dt * 3); if (q.t > q.life || q.x > viewRight + 160 || q.x < viewLeft - 160 || q.y > gndBottom + 120 || q.y < gndTop - 120) q.on = false; continue; }
    leaves++; const g = life25Gust(q.x, q.y), v = g > 0.12 ? L.wv * (0.25 + 0.75 * g) * q.s1 : 0, e = Math.min(1, dt * (v ? 2.5 : 1.5)); q.vx += (L.wx * v - q.vx) * e; q.vy += (L.wy * v - q.vy) * e; const sp = Math.hypot(q.vx, q.vy); q.vz -= 90 * dt; if (g > 0.12) q.vz += (70 + 60 * g) * (0.5 + 0.7 * Math.sin(G.t * 3.1 + q.ph * 2)) * dt; q.z += q.vz * dt; if (q.z < 0) { q.z = 0; q.vz = sp > 40 ? sp * 0.28 * L.rnd() : 0; if (sp < 6) q.vx = q.vy = 0; } if (q.z > 34) q.vz -= 60 * dt;
    q.x += q.vx * dt; q.y += q.vy * dt; q.ph += dt * sp * 0.075; if (q.x > viewRight + 60) q.x = viewLeft - 50; else if (q.x < viewLeft - 60) q.x = viewRight + 50; if (q.y > gndBottom + 60) q.y = gndTop - 50; else if (q.y < gndTop - 60) q.y = gndBottom + 50; if (q.x > 0 && q.y > 0 && q.x < w.W && q.y < w.H) q.gz = t25At(w, q.x, q.y); }
  if (leaves < 15) { const q = life25Bit(1); if (q) { q.x = G.cam.x + life25R(-hw, hw); q.y = G.cam.y + life25R(-hh, hh); q.v = L.rnd() < 0.5 ? 0 : 1; q.s0 = life25R(0.8, 1.3) * (L.biome === 'hive' ? 5.2 : 3.6); q.s1 = life25R(0.65, 1.1); q.gz = t25At(w, clamp(q.x, 0, w.W), clamp(q.y, 0, w.H)); q.life = 1e9; } }
  if (drift < 9 && L.rnd() < dt * 9) { const x = G.cam.x + life25R(-hw - 60, hw), y = G.cam.y + life25R(-hh, hh); if (life25Gust(x, y) > 0.35) { const q = life25Bit(2); if (q) { q.x = x; q.y = y; q.gz = t25At(w, clamp(x, 0, w.W), clamp(y, 0, w.H)); q.life = life25R(1.6, 3); q.s0 = life25R(48, 95); q.s1 = life25R(0.12, 0.19); q.v = (L.rnd() * 4) | 0; q.a = 0; } } }
}

/* ---------- drawing ---------- */
function life25Ground(w) { // on the finished ground, before anything stands on it
  LF25.ok = false; if (!V25.on || LF25.off || !life25Ready(w)) return; LF25.ok = true; life25Update(w);
  const L = LF25, K = T25R.K, pr = pimg('p25/life-prints-' + L.biome), bits = pimg('p25/life-bits-' + L.biome), wet = WX.dens || 0, last = L.biome === 'frost' ? (w.weather === 'blizzard' ? lerp(120, 26, wet) : 150) : isStorm(w.weather) ? lerp(170, 40, WX.gust || 0) : 190, ga = L.biome === 'frost' ? 0.92 : 0.85;
  ctx.save();
  for (let i = 0; i < L.NT; i++) { const q = L.T[i], age = G.t - q.t; if (age > last || age < 0 || q.x < viewLeft - 20 || q.x > viewRight + 20 || q.y - q.z < gndTop - 20 || q.y - q.z > gndBottom + 20) continue; const f = age / last, s = q.s; ctx.globalAlpha = ga * q.a * (f < 0.4 ? 1 : (1 - f) / 0.6); ctx.drawImage(pr, q.c * 64, q.k * 64, 64, 64, q.x - s, q.y - q.z - s, s * 2, s * 2); }
  const wa = Math.atan2(L.wy, L.wx);
  for (const q of L.B) if (q.on && q.kind === 2) { const f = q.t / q.life, a = q.a * Math.sin(f * Math.PI) * (L.biome === 'frost' ? 0.62 : 0.3); if (a < 0.02) continue; ctx.save(); ctx.translate(q.x, q.y - q.gz * K); ctx.rotate(wa + 0.10 * Math.sin(q.t * 2.6 + q.ph)); ctx.globalAlpha = a; ctx.drawImage(bits, q.v * 256, 128, 256, 64, -q.s0, -q.s0 * q.s1, q.s0 * 2, q.s0 * q.s1 * 2); ctx.restore(); }
  for (const q of L.B) if (q.on && q.kind === 1) life25Leaf(bits, q, K);
  // shadows of what is in the air
  const lv = L.lv, sh = lv && pimg('p25/life-shadow'); if (sh) { ctx.save(); ctx.translate(lv.x + 135 * PL25.sx, lv.y + 135 * PL25.sy); ctx.rotate(lv.a); ctx.globalAlpha = 0.42 * (1 - 0.65 * DN.dark); ctx.drawImage(sh, -190, -170, 380, 340); ctx.restore(); }
  if (L.FL && PL25.at[L.FL.k] && pl25Ok(L.FL.k)) { PL25.shade = true; for (const b of L.F) if (b.on && b.st === 1) { pl25Begin(b.x, b.y, b.z, b.gz); PL25.a = b.fa * clamp(1.05 - b.z / 260, 0.35, 0.9) * (1 - 0.6 * DN.dark); pl25Cell(L.FL.k, b.pose * 16 + pl25Yaw(b.a, 16), 0, 0, -26 * LF25.BK, null, LF25.BK); pl25End(); } PL25.shade = false; }
  if (L.biome === 'frost') for (const j of L.J) if (j.on) { const z = j.z, x = j.x + z * PL25.sx, y = j.y + z * PL25.sy - j.gz * K, R = 42 * j.k; ctx.globalAlpha = 0.26 * j.fa * (1 - 0.7 * DN.dark); ctx.drawImage(lightSprite('26,40,70'), x - R, y - R, R * 2, R * 2); }
  ctx.restore();
}
function life25Leaf(im, q, K) { const s = q.s0, f = (q.ph | 0) & 7, y = q.y - (q.gz + q.z) * K; if (q.z > 1) { ctx.globalAlpha = 0.22; ctx.drawImage(lightSprite('8,6,10'), q.x + q.z * PL25.sx - s * 0.8, q.y - q.gz * K + q.z * PL25.sy - s * 0.6, s * 1.6, s * 1.2); } ctx.globalAlpha = 0.95; ctx.drawImage(im, (q.v * 8 + f) * 64, 192, 64, 64, q.x - s, y - s, s * 2, s * 2); }
function life25Crit(c) { const n = c.K ? c.K.n : c.n, A = PL25.at[n]; if (!A || !pl25Ok(n)) return; const Y = A.meta.yaws; pl25Begin(c.x, c.y, c.z, c.gz); PL25.a = c.fa; PL25.ga = 0.5; const k = c.K ? c.K.k : LF25.BK; pl25Cell(n, c.pose * Y + pl25Yaw(c.a, Y), 0, 0, c.K && c.K.lift ? -c.K.lift * k : 0, null, k); pl25End(); }
function life25Queue() { if (!life25On()) return; const L = LF25; for (const c of L.A) if (c.on && inView(c.x, c.y, 40)) v25Put(life25Crit, c); if (L.FL) for (const b of L.F) if (b.on && b.st !== 1 && inView(b.x, b.y, 40)) { b.n = L.FL.k; v25Put(life25Crit, b); } }
function life25Air() { // over the units; small, thin or far from the soldier, so it hides nothing
  if (!life25On()) return; const L = LF25, bits = pimg('p25/life-bits-' + L.biome), K = T25R.K; ctx.save();
  if (bits) for (const q of L.B) if (q.on && q.kind === 0) { const f = q.t / q.life, s = lerp(q.s0, q.s1, Math.sqrt(f)); ctx.globalAlpha = q.a * (1 - f) * Math.min(1, f * 8); ctx.drawImage(bits, q.v * 128, 0, 128, 128, q.x - s, q.y - (q.gz + q.z) * K - s, s * 2, s * 2); }
  if (L.FL && pl25Ok(L.FL.k)) for (const b of L.F) if (b.on && b.st === 1) { pl25Begin(b.x, b.y, b.z, b.gz); PL25.a = b.fa; PL25.nh = false; pl25Cell(L.FL.k, b.pose * 16 + pl25Yaw(b.a, 16), 0, 0, -26 * LF25.BK, null, LF25.BK); pl25End(); }
  const im = L.biome === 'frost' && pimg('p25/life-jelly'); if (im) for (const j of L.J) if (j.on) { const s = 0.33 * j.k; ctx.save(); v25Up(ctx, j.x, j.y, j.gz + j.z); ctx.globalAlpha = 0.88 * j.fa; ctx.drawImage(im, (j.ph | 0) * 192, 0, 192, 288, -96 * s, -95 * s, 192 * s, 288 * s); ctx.restore(); }
  if (L.lv) life25GreatDraw(L.lv, 1.15);
  const g = L.big, sh = g && pimg('p25/life-shadow'); if (sh) { ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.a); ctx.globalAlpha = 0.36 * (1 - 0.65 * DN.dark); const b = 1 + 0.035 * Math.sin(g.t * 1.3); ctx.drawImage(sh, -560, -330 * b, 1120, 660 * b); ctx.restore(); }
  ctx.restore();
}
function life25Glow(g) { if (!life25On() || LF25.biome !== 'frost') return; const im = pimg('p25/life-jelly-g'); if (!im) return; for (const j of LF25.J) if (j.on) { const s = 0.33 * j.k; g.save(); v25Up(g, j.x, j.y, j.gz + j.z); g.globalAlpha = (0.1 + 0.4 * DN.dark) * j.fa; g.drawImage(im, (j.ph | 0) * 96, 0, 96, 144, -96 * s, -95 * s, 192 * s, 288 * s); g.restore(); } }
