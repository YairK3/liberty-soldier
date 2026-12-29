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
   Hooks: 04i drawColoGround (e25Ground: queues everything), drawColoAir (e25Air: smoke, marks), coloLights (e25Lights), updateColossi
   (e25Tick, cosmetic, own random stream), spawnColossus (e25Preload); 09b-director dirShot (e25Shot). */
const E25 = {
  K: 5, HIP: [43, 77, 250], ANKLE: 31, TH: 135, SH: 300, TOP: 1400, // hip in the hull's frame, ankle height, bone lengths
  names: ['e25-tower', 'e25-hull', 'e25-hopper', 'e25-gun', 'e25-foot', 'e25-thigh', 'e25-shin', 'e25-fallen', 'e25-slump'],
  CH: [[-25, -33, 1362], [-32, 22, 1272], [28, -27, 1202]], // chimney mouths
  FALL: 0.55, HIT: 2.15, KEEP: 40, // death: the tower starts to go, hits the ground; seconds until the wreck has faded
  SM: [], rnd: mulberry32(0xe25), ok: false, asked: false, lay: null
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
function e25St(B) { return B.e25 || (B.e25 = { y: pl25Yaw(B.ang, 24), y0: 0, yt: 1, a: B.ang, dz: 0, sx: 0, sy: 0, vz: 0, op: 0, wake: -1, dir: 1, up: [0, 0, 0, 0], hop: {}, top: {}, legs: [{}, {}, {}, {}], smk: 0, hit: false, kick: 0 }); }

/* ---------- pose ---------- */
const E25L = [0, 1, 2, 3].map(() => ({ hx: 0, hy: 0, hz: 0, kx: 0, ky: 0, kz: 0, ax: 0, ay: 0, az: 0, yt: 0, pt: 0, ys: 0, ps: 0, fy: 0, out: 0 }));
/* leg i: hip on the hull, ankle over the foot, knee bent up and outward */
function e25Leg(B, i) {
  const S = e25St(B), L = E25L[i], f = B.feet[i], sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, ca = Math.cos(S.a), sa = Math.sin(S.a), g = groundZ(B.x, B.y);
  const lx = sx * E25.HIP[0], ly = sy * E25.HIP[1], hj = hitOff(B.body); L.hx = B.x + S.sx + hj.x + ca * lx - sa * ly; L.hy = B.y + S.sy + hj.y + sa * lx + ca * ly; L.hz = g + E25.HIP[2] + S.dz;
  const sq = B.dead ? clamp(-S.dz / 190, 0, 1) : 0, ox = ca * sx * 0.55 - sa * sy, oy = sa * sx * 0.55 + ca * sy, ol = Math.hypot(ox, oy); // the way this leg points
  const fx = f.x + ox / ol * 70 * sq, fy = f.y + oy / ol * 70 * sq; // the feet skid out as it goes down
  L.up = Math.max(0, (B.lift[i] || 0)) * 62; L.ax = fx; L.ay = fy; L.az = groundZ(fx, fy) + E25.ANKLE + L.up;
  const dx = L.ax - L.hx, dy = L.ay - L.hy, dz = L.az - L.hz, d = clamp(Math.hypot(dx, dy, dz), E25.SH - E25.TH + 2, E25.SH + E25.TH - 2), ux = dx / d, uy = dy / d, uz = dz / d;
  const a = (E25.TH * E25.TH - E25.SH * E25.SH + d * d) / (2 * d), h = Math.sqrt(Math.max(0, E25.TH * E25.TH - a * a));
  let bx = ox / ol, by = oy / ol, bz = 0; const k = bx * ux + by * uy; bx -= ux * k; by -= uy * k; bz -= uz * k; const bl = Math.hypot(bx, by, bz) || 1;
  L.kx = L.hx + ux * a + bx / bl * h; L.ky = L.hy + uy * a + by / bl * h; L.kz = L.hz + uz * a + bz / bl * h;
  const o = (p, q, r) => { const l = Math.hypot(p, q); return [Math.atan2(q, p), Math.atan2(r, l)]; };
  let t = o(L.kx - L.hx, L.ky - L.hy, L.kz - L.hz); L.yt = t[0]; L.pt = t[1]; t = o(L.ax - L.kx, L.ay - L.ky, L.az - L.kz); L.ys = t[0]; L.ps = t[1];
  L.fy = Math.atan2(oy, ox); L.out = oy; return L;
}

/* ---------- drawing (called by the depth queue: first a shadow pass, then the bodies) ---------- */
/* a limb whose joint is at x, y, h, pointing along yaw and pitch: the nearest cell, turned the few degrees that are left */
function e25Limb(name, x, y, h, yaw, pit) {
  const m = PL25.meta[name], P = m.pitches, n = m.yaws, pd = pit * 180 / Math.PI; let r = 0; for (let i = 1; i < P.length; i++) if (Math.abs(P[i] - pd) < Math.abs(P[r] - pd)) r = i;
  const c = pl25Yaw(yaw, n), y0 = c / n * TAU, p0 = P[r] * Math.PI / 180, J = m.J * E25.K, dx = x - PL25.x, dy = y - PL25.y, dz = h - PL25.gz;
  if (PL25.shade) { pl25Cell(name, r * n + c, dx, dy, dz - J, null, E25.K); return; }
  const ax = Math.cos(p0) * Math.cos(y0), ay = Math.cos(p0) * Math.sin(y0) * V25.KY - Math.sin(p0) * V25.KZ, bx = Math.cos(pit) * Math.cos(yaw), by = Math.cos(pit) * Math.sin(yaw) * V25.KY - Math.sin(pit) * V25.KZ;
  const rot = clamp(angDiff(Math.atan2(ay, ax), Math.atan2(by, bx)), -0.35, 0.35), k = clamp(Math.hypot(bx, by) / Math.max(0.1, Math.hypot(ax, ay)), 0.8, 1.25), sx = dx, sy = dy * V25.KY - dz * V25.KZ; // k: the foreshortening between the two pitches
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(by, bx)); ctx.scale(k, 1); ctx.rotate(-Math.atan2(by, bx) + rot); ctx.translate(-sx, -sy);
  pl25Cell(name, r * n + c, dx, dy, dz - J, null, E25.K); ctx.restore();
}
function e25DrawLeg(i, B) {
  const S = e25St(B), L = e25Leg(B, i), f = S.legs[i];
  pl25Begin(L.ax, L.ay, 0); PL25.a = B.dead ? S.al : v25Fade(f, L.ax, L.ay, 42, 300); if (PL25.shade) PL25.a = S.al; const fl = B.legs[i].flash > 0 && !B.dead ? 0.35 : 0;
  PL25.fl = fl; pl25Cell('e25-foot', pl25Yaw(L.fy, 16), 0, 0, L.up, null, E25.K);
  e25Limb('e25-shin', L.kx, L.ky, L.kz, L.ys, L.ps); e25Limb('e25-thigh', L.hx, L.hy, L.hz, L.yt, L.pt); pl25End(); PL25.fl = 0;
}
/* one part of the body in the notch it is in, dissolving from the last one while it clunks over */
function e25Part(name, S, off, a) {
  if (PL25.shade && S.al === 1) a = 1; // a see-through tower still throws its shadow
  const t = S.yt; if (t < 1 && !PL25.shade) { PL25.a = a * Math.min(1, 2 - 2 * t); pl25Cell(name, S.y0 + off, 0, 0, 0, null, E25.K); PL25.a = a * Math.min(1, 2 * t); } else PL25.a = a;
  pl25Cell(name, (t < 0.5 && PL25.shade ? S.y0 : S.y) + off, 0, 0, 0, null, E25.K); PL25.a = a;
}
function e25DrawBody(B) {
  const S = e25St(B), ca = Math.cos(S.a), sa = Math.sin(S.a), low = B.dead ? S.al * (1 - e25Ease((B.deadT - 0.5) / 0.5)) : v25Fade(S.hop, B.x, B.y, 85, 330), top = B.dead ? 0 : v25Fade(S.top, B.x, B.y, 100, E25.TOP);
  const furn = B.dead ? Math.max(0, 1 - B.deadT) : 0.72 + 0.14 * Math.sin(G.t * 5) + 0.08 * Math.sin(G.t * 13.7), tl = B.tell > 0 ? 0.5 + 0.5 * Math.sin(G.t * 20) : 0, fl = B.flash > 0 && !B.dead ? 0.22 : 0;
  const gun = () => { if (B.dead) return; const x = ca * 72, y = sa * 72, i = pl25Yaw(B.gunA, 32), r = S.kick * 9, z = PL25.z; PL25.a = Math.max(low, 0.75); PL25.ga = 0.9;
    if (B.gunDead) return; PL25.fl = B.gun.flash > 0 ? 0.8 : 0; PL25.z = 0; pl25Cell('e25-gun', i, x - Math.cos(B.gunA) * r, y - Math.sin(B.gunA) * r, S.dz * 0.4, null, E25.K); PL25.z = z; };
  const hj = hitOff(B.body); pl25Begin(B.x + S.sx + hj.x, B.y + S.sy + hj.y, S.dz); PL25.ga = furn; // big hits rock it on its legs (04n-hits)
  if (sa <= 0) gun(); PL25.fl = fl; PL25.ga = furn;
  if (low > 0.01) e25Part('e25-hopper', S, S.op > 0.5 ? PL25.meta['e25-hopper'].yaws : 0, low);
  if (!PL25.shade && !B.dead && (tl > 0 || S.op > 0)) { PL25.a = 1; pl25Lamp(S.a, [30, 0, 60 - S.dz], '255,90,40', 90, (0.25 + 0.35 * tl + 0.3 * S.op) * low); }
  if (sa > 0) gun(); PL25.fl = fl; PL25.ga = furn;
  if (B.dead && B.deadT >= E25.HIT) { pl25End(); PL25.fl = 0; return; }
  e25Part('e25-hull', S, 0, B.dead ? S.al : S.hop.fa);
  if (B.dead) e25Topple(B, S); else e25Part('e25-tower', S, 0, top);
  if (!PL25.shade && !B.dead) { // warning lamps turning on the hull corners and the mast
    PL25.a = 1; const sp = G.t * (B.tell > 0 || B.open > 0 ? 9 : 2.6); for (const [x, y, z, w] of [[0, 77, 287, low], [0, -77, 287, low], [35, 25, 1253, top], [65, 55, 1057, top], [65, -55, 1057, top]]) { const b = Math.pow(Math.max(0, Math.sin(sp + z * 0.01 + y)), 3); if (b > 0.03) pl25Lamp(S.a, [x, y, z], z > 1200 ? '255,70,50' : '255,190,90', 34, b * w); } }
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
  PL25.a = a; PL25.ga = clamp(1.2 - (B.deadT - E25.HIT) / 22, 0.1, 1) * (0.8 + 0.2 * Math.sin(G.t * 6 + k)); pl25Cell(k ? 'e25-fallen' : 'e25-slump', k ? (S.dir > 0 ? 0 : 1) : pl25Yaw(B.ang, PL25.meta['e25-slump'].yaws), 0, 0, 0, null, E25.K); pl25End();
}
pl25Shadows('e25DrawLeg', 'e25DrawBody', 'e25DrawWreck');

/* ---------- hooks from 04i ---------- */
function e25Ground(B, vis) { // queues everything; true = drawn in 2.5D
  if (!e25Ready()) return false; const S = e25St(B); S.al = B.dead ? clamp((E25.KEEP - B.deadT) / 6, 0, 1) : 1; if (S.al <= 0) return true;
  d25Chunks(); d25DrawCracks(vis); d25DebrisShade(vis);
  const x = w2sx(B.x), r = (B.dead ? 1150 : 330) * SCALE, y = w2sy(B.y, groundZ(B.x, B.y)); if (x < -r || x > VW + r || y < -330 * SCALE || y > VH + E25.TOP * V25.KZ * SCALE) return true;
  if (B.dead && B.deadT >= E25.HIT) { V25Q.add(B.y, e25DrawWreck, 0, B); V25Q.add(B.y + 26, e25DrawWreck, 1, B); return true; }
  for (let i = 0; i < 4; i++) { const f = B.feet[i], L = e25Leg(B, i); V25Q.add(L.out < 0 ? Math.min(f.y, B.y - 1) : Math.max(f.y, B.y + 1), e25DrawLeg, i, B); }
  V25Q.add(B.y, e25DrawBody, B); return true;
}
function e25Air(B, vis) { // smoke above everything, then the marks
  if (!e25Ready()) return false; void vis; if (!FX.smokeMask) buildBlastSprites(); const g = ctx; if (D25.chunk) d25DrawDebris();
  for (const q of E25.SM) { const k = q.t / q.life, s = q.s * (0.5 + 1.3 * Math.sqrt(k)), x = w2sx(q.x), y = w2sy(q.y, q.h); if (x < -s * SCALE || x > VW + s * SCALE || y < -s * SCALE || y > VH + s * SCALE) continue;
    g.save(); v25Up(g, q.x, q.y, q.h); g.rotate(q.a + k * q.w); g.globalAlpha = q.al * Math.min(1, k * 7) * Math.pow(1 - k, 1.2); g.drawImage(smokeSprite(q.c, q.v % FX.smokeMask.length), -s, -s, s * 2, s * 2); g.restore(); }
  g.globalAlpha = 1; if (!B.dead) e25Marks(B); return true;
}
/* brackets on what is worth shooting right now: the chin gun, the open belly, the furnace core while you stand behind it */
function e25Mark(x, y, z, r, w, col, a) {
  const g = ctx; g.save(); v25Up(g, x, y, z); g.globalAlpha = a; g.lineCap = 'round';
  for (let p = 0; p < 2; p++) { g.strokeStyle = p ? col : 'rgba(20,6,2,.75)'; g.lineWidth = p ? 2.6 : 5.4; g.beginPath(); for (let i = 0; i < 4; i++) { const a0 = w + i / 4 * TAU; g.moveTo(Math.cos(a0 - 0.42) * r, Math.sin(a0 - 0.42) * r); g.arc(0, 0, r, a0 - 0.42, a0 + 0.42); } g.stroke(); }
  g.restore();
}
function e25Marks(B) {
  if (!B.awake) return; const p = G.player, z = groundZ(B.x, B.y) + V25.AIM_Z, w = B.t * 0.7, ca = Math.cos(B.ang), sa = Math.sin(B.ang), pu = 1 + 0.06 * Math.sin(B.t * 6);
  if (!B.gunDead) e25Mark(B.x + ca * 72, B.y + sa * 72, z + 12, 25 * pu, w, '#ffb45a', 0.85);
  if (B.open > 0) e25Mark(B.x, B.y, z + 48, 66 * pu, -w, '#ffe2a8', 1);
  else { const off = Math.abs(angDiff(B.ang, Math.atan2(p.y - B.y, p.x - B.x))), k = clamp((off - 2.1) / 0.3, 0, 1); if (k > 0) e25Mark(B.x - ca * 62, B.y - sa * 62, z + 60, 38 * pu, w, '#ffe2a8', k); }
}
function e25Lights(B, L, E) { // replaces the factory's lights in coloLights
  if (!e25Ready()) return false; const S = e25St(B), ca = Math.cos(S.a), sa = Math.sin(S.a), fk = 0.85 + 0.15 * Math.sin(G.t * 7.3), g = groundZ(B.x, B.y), pt = typeof lit25Light === 'function';
  const at = (d, z, r, c, a) => { const x = B.x + ca * d, y = B.y + sa * d; L(x, y, r, c, a * fk); if (pt) lit25Light(x, y, g + z, r, c, a * 1.3 * fk, false); void E; };
  at(-105, 70, 260, '255,140,50', 0.6); at(95, 60, 200, '255,90,60', 0.3); if (B.open > 0 || B.tell > 0) at(0, 60, 330, '255,120,50', B.open > 0 ? 0.85 : 0.4 + 0.3 * Math.sin(G.t * 20)); L(B.x, B.y, 420, '255,130,60', 0.16);
  // floodlights on the tower's near side, too high to reach the ground. The light pass stores heights up to LIT25.HMAX: a point above that is read as one at HMAX further north
  if (pt && !B.dead) for (let i = 0; i < 3; i++) { const z = 480 + i * 330, m = LIT25.HMAX, o = Math.max(0, z - m); lit25Light(B.x + (i - 1) * 110, B.y + 230 - o * V25.KZ / V25.KY, g + Math.min(z, m) + 20, 440, '255,200,150', 1.1 * (0.25 + 0.75 * DN.dark), false); }
  return true;
}
/* framing for the director: the whole tower when it wakes and when it falls, the fight round its legs in between. Returns the zoom floor */
function e25Shot(B) {
  const S = e25St(B);
  if (B.dead) { const f = e25Tilt(B) / (Math.PI / 2); dirSee(B.x, B.y, 330 + E25.TOP * 0.75 * (1 - f), 150); if (B.deadT > E25.FALL) dirSee(B.x + S.dir * 900 * f, B.y, 200, 100); return DIR_K.boss; }
  if (S.wake >= 0 && S.wake < 4.2) { dirSee(B.x, B.y, E25.TOP + 40, 150); return DIR_K.boss; }
  dirSee(B.x, B.y, 520, 160); return DIR_K.lane;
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
  D25.DEB.length && !(G.colossi || []).some(o => o.kind === 'worm') && d25Debris(dt);
  if (S.w !== G.world) { S.w = G.world; E25.SM.length = 0; }
  S.kick = Math.max(0, S.kick - dt * 9); if (B.burst !== S.burst) { if (B.burst < S.burst) S.kick = 1; S.burst = B.burst; }
  if (B.gunDead && !S.gunGone) { S.gunGone = true; const x = B.x + Math.cos(B.ang) * 72, y = B.y + Math.sin(B.ang) * 72; for (let i = 0; i < 14; i++) d25Deb(x, y, groundZ(x, y) + 60, rand(-240, 240), rand(-240, 240), rand(150, 480), rand(4, 11), 3); }
  if (B.dead) { e25Death(B, S, dt, hi); return; }
  if (B.awake) S.wake = S.wake < 0 ? 0 : S.wake + dt;
  // the hull turns notch by notch
  const n = 24, d = angDiff(S.y / n * TAU, B.ang); if (S.yt < 1) S.yt = Math.min(1, S.yt + dt / 0.2); else if (Math.abs(d) > TAU / n * 0.56) { S.y0 = S.y; S.y = (S.y + Math.sign(d) + n) % n; S.yt = 0; S.vz -= 26; AU.play('heavyservo', 0, B.x, B.y); }
  S.a += angDiff(S.a, S.y / n * TAU) * (1 - Math.exp(-14 * dt));
  // weight: it sinks onto the standing legs while a pair swings, and every footfall jolts it
  let lift = 0, mx = 0, my = 0, c = 0; for (let i = 0; i < 4; i++) { const f = B.feet[i]; lift += B.lift[i]; if (f.t > 0) S.up[i] = 1; else { if (S.up[i]) { S.up[i] = 0; S.vz -= 60; e25Dust(f.x, f.y, Math.round(16 * hi), 210, 24); for (let k = 0; k < 5 * hi; k++) d25Deb(f.x + rand(-30, 30), f.y + rand(-24, 24), groundZ(f.x, f.y) + 6, rand(-120, 120), rand(-120, 120), rand(120, 320), rand(3, 9), 2); } const h = foundryFootHome(B, i); mx += f.x - h.x; my += f.y - h.y; c++; } }
  const e = 1 - Math.exp(-3 * dt); S.sx += ((c ? mx / c * 0.18 : 0) - S.sx) * e; S.sy += ((c ? my / c * 0.18 : 0) - S.sy) * e;
  const to = -lift * 8 + Math.sin(B.t * 1.3) * 2.5 - (S.op > 0 ? 16 : 0); S.vz += ((to - S.dz) * 90 - S.vz * 11) * dt; S.dz += S.vz * dt;
  const was = S.op; S.op = B.open > 0 ? Math.min(1, S.op + dt * 5) : Math.max(0, S.op - dt * 3);
  if (S.op > 0.5 && was <= 0.5 && B.open > 0) { S.vz -= 70; for (let k = -1; k <= 1; k++) { const a = B.ang + k * Math.PI / 2, x = B.x + Math.cos(a) * 95, y = B.y + Math.sin(a) * 95; e25Dust(x, y, Math.round(9 * hi), 150, 20); for (let i = 0; i < 4 * hi; i++) e25Smoke(x, y, groundZ(x, y) + 60, rand(22, 36), rand(1, 1.8), rand(40, 90), 0.35, '#b9b4ac'); } } // the ramps slam down in steam
  // chimneys: a slow black column, faster when it is working
  S.smk -= dt * hi * (B.awake ? B.open > 0 || B.tell > 0 ? 2.2 : 1.3 : 0.6);
  if (S.smk <= 0) { S.smk = 0.16; const k = (Math.random() * 3) | 0, q = E25.CH[k], ca = Math.cos(S.a), sa = Math.sin(S.a); e25Smoke(B.x + ca * q[0] - sa * q[1], B.y + sa * q[0] + ca * q[1], groundZ(B.x, B.y) + q[2] + S.dz, rand(34, 52), rand(3, 4.6), rand(110, 170), 0.5, k ? '#4a4642' : '#35322f'); }
  if (B.gunDead && Math.random() < dt * 7 * hi) e25Smoke(B.x + Math.cos(B.ang) * 60, B.y + Math.sin(B.ang) * 60, groundZ(B.x, B.y) + 110, rand(12, 20), rand(1.2, 2), rand(50, 90), 0.45, '#35322f');
  const hurt = 1 - B.hp / B.max; if (hurt > 0.5 && Math.random() < dt * (hurt - 0.4) * 16 * hi) { const a = Math.random() * TAU, z = rand(220, 900); e25Smoke(B.x + Math.cos(a) * 60, B.y + Math.sin(a) * 50, groundZ(B.x, B.y) + z, rand(20, 40), rand(1.4, 2.4), rand(70, 130), 0.5, '#2c2927'); if (Math.random() < 0.4) d25Deb(B.x + Math.cos(a) * 60, B.y + Math.sin(a) * 60, groundZ(B.x, B.y) + z, rand(-60, 60), rand(-20, 60), rand(-20, 90), rand(3, 5), 2, 2); } // below half it burns
}
function e25Death(B, S, dt, hi) {
  const t = B.deadT, g = groundZ(B.x, B.y), p = G.player;
  if (!S.fell) { S.fell = 1; S.dir = p.x > B.x ? -1 : 1; if (S.y0 !== S.y) S.yt = 1; S.dz0 = S.dz; } // it falls away from the soldier
  S.dz = S.dz0 - 190 * e25Ease(t / 0.95);
  if (t > 0.8 && S.fell < 2) { S.fell = 2; e25Dust(B.x, B.y, Math.round(34 * hi), 430, 40); G.shake = Math.max(G.shake, 14); AU.play('bigboom', 0, B.x, B.y); } // the hull drops to the ground
  if (t < E25.HIT && Math.random() < dt * 40 * hi) { const th = e25Tilt(B), z = rand(300, 1300), x = B.x + S.dir * Math.sin(th) * z + rand(-50, 50), h = g + Math.cos(th) * z + 60; e25Smoke(x, B.y + rand(-30, 40), h, rand(24, 50), rand(1.4, 2.4), rand(20, 80), 0.5, '#3a3633'); d25Deb(x, B.y + rand(-40, 40), h, S.dir * rand(0, 160), rand(-60, 60), rand(-60, 120), rand(3, 9), 3, Math.random() < 0.5 ? 2 : 0); }
  if (t >= E25.HIT && !S.hit) { S.hit = true; const n = 9;
    for (let i = 0; i < n; i++) { const x = B.x + S.dir * (70 + i * 115), y = B.y + 26; e25Dust(x, y + 20, Math.round(12 * hi), 380, 44); for (let k = 0; k < 6 * hi; k++) d25Deb(x + rand(-50, 50), y + rand(-40, 40), g + 40, rand(-260, 260), rand(-260, 260), rand(200, 760), rand(5, 20), 3.4); for (let k = 0; k < 4 * hi; k++) e25Smoke(x + rand(-50, 50), y + rand(-30, 50), g + rand(20, 120), rand(60, 110), rand(1.8, 3.2), rand(20, 70), 0.55, '#5a544e'); }
    d25Crack(B.x + S.dir * 560, B.y + 26, 320, 0); d25Crack(B.x, B.y, 220, 0.6); addLight(B.x + S.dir * 500, B.y, 600, '255,150,70', 0.5, 0.8, true); G.shake = Math.max(G.shake, 24); AU.play('bigboom', 0, B.x + S.dir * 400, B.y); AU.play('heavy', 0, B.x, B.y); dirBlast(B.x + S.dir * 400, B.y, 240); }
  if (t > E25.HIT && t < 26 && Math.random() < dt * 12 * hi * (1 - t / 30)) { const z = Math.random() < 0.4 ? 0 : rand(60, 1000); e25Smoke(B.x + S.dir * z, B.y + rand(0, 40), g + 90, rand(26, 46), rand(2.4, 4), rand(60, 110), 0.5, '#2f2c2a'); }
}
