/* 2.5D falling and flying things: drop pods, the Heron, orbital shells, jet strikes and meteors with a real height over the ground.
   Projection, sun and helpers: docs/25d.md. Only active when is25d(); with the switch off every *At helper returns the exact numbers
   the flat game always used, so the hooks in 07-art, 07h, 07i, 07j, 08-fx and 09-render change nothing.
   Gameplay is untouched: landing times and positions still come from G.pods / p.dropT / G.strikes / updateHeron / G.jets; this file
   only decides where a thing that is still in the air is drawn.
   Everything is a ground point plus a height h: the body is drawn upright (v25Up) at groundZ + h, its shadow flat on the ground where
   the sun (V25.SUN, from the west) puts it, so the gap between the two is the height you read.
   The WebGL light thread (08g-sky25, g25On()) draws pods, shells, bombs and meteors itself: ours step aside then, and the *At helpers
   follow its fall lines so the lights and glows stay on its bodies. 
   07p-pods25 draws the pods, the Heron and the jets with art baked for the tilted camera; it takes the ship's braking height (heronAt), the
   jets' place (jetDist25, FALL.jetH) and the wash (fallWashQueue) from here. podArt, heronArt and jetArt are the stand-ins until it is loaded. */
const FALL = {
  jetH: 260, jetLead: 0.06, // jet altitude; how far ahead of its game clock it is drawn (s), so its bombs trail behind it in an arc
  bombT: 0.36,              // seconds a jet's bomb is in the air
  shellT: 0.45, meteorT: 0.9, // seconds of visible fall
  podLean: 0.18,            // pods come in from the upper left: x per unit of height
  heronFar: 1700,           // the Heron is 1 / (1 + h / heronFar) of its size while it is up: it grows as it comes in
  washH: 170,               // engine wash reaches the ground below this height
  // H = height it comes into view at, sx/sy = lean back per unit of height (same lines as S25K in 08g)
  shell: { H: 1100, sx: 0.2, sy: 0.12 }, meteor: { H: 1000, sx: 0.62, sy: 0.18 }
};
POD25.JET = FALL.jetH; // the tilted jet (07p-pods25) flies at the height its bombs drop from
const FP = { x: 0, y: 0, s: 1, h: 0 }; // shared result of the *At helpers (no allocations); x, y are world-frame draw coordinates, lift included
const FSUN = { x: -V25.SUN[0] / V25.SUN[2], y: -V25.SUN[1] / V25.SUN[2] }; // ground shadow offset per unit of height: east and a little north
function fallSky() { return typeof g25On === 'function' && g25On(); } // the WebGL sky thread draws pods, shells and meteors
function fallAt(x, y, h, sx, sy, s) { FP.x = x - sx * h; FP.y = y - sy * h + v25Lift(groundZ(x, y) + h); FP.s = s; FP.h = h; return FP; }
function fallShadowAt(x, y, h) { const X = x + FSUN.x * h, Y = y + FSUN.y * h; FP.x = X; FP.y = Y + v25Lift(groundZ(X, Y)); return FP; }
function fallWin() { return is25d() ? FALL.shellT : 0.3; }
function strikeTop() { return viewTopY(40); }
/* a craft's own plane (nose +x, right wing +y) in the air, projected: yaw clockwise from east, pitch nose up, roll right wing down.
   Level it is the plain top-down art (never squashed); pitch and roll move its nose and wings up and down the screen. */
function fallAir(g, yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), kz = V25.KZ;
  g.transform(cy * cp, sy * cp - sp * kz, -sy * cr + cy * sp * sr, cy * cr + sy * sp * sr + sr * cp * kz, 0, 0);
}
const FSPR = {}; // small sprites drawn once: 5 px per unit
function fallSpr(k, w, h, fn) { let c = FSPR[k]; if (!c) { c = FSPR[k] = fxCanvas(w * 5, h * 5); const g = c.getContext('2d'); g.scale(5, 5); g.translate(w / 2, h / 2); fn(g); } return c; }
function fallSil(im, k) { let c = FSPR[k]; if (!c) { c = FSPR[k] = fxCanvas(im.width >> 1, im.height >> 1); const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0c0f13'; g.fillRect(0, 0, c.width, c.height); } return c; }

/* the drop into a 2.5D world is held in the dark (11-main) while its ground loads: ash waits in 07o-terrain25, the rest here for the ground
   materials, or the first tiles are baked without them and the wide opening view shows a patchwork. 20 s at most */
const DROPW = { w: null, t: 0 };
function dropWaiting(w, dt) {
  if (art25Waiting(w, dt)) return true; if (!w || !w.pal || (t25World(w) && !T25R.bad) || !paintOn()) return false;
  const b = w.pal.deco; let miss = false;
  for (let i = 0; i <= (GK_N[b] || 0); i++) for (const n of i ? ['gm-' + b + '-' + i, 'gm-' + b + '-' + i + 'm'] : ['gm-' + b + '-0']) if (!pimg(n) && !PAINT.img[n].bad) miss = true;
  if (!miss) return false; if (DROPW.w !== w) { DROPW.w = w; DROPW.t = 0; } return (DROPW.t += dt) < 20;
}

/* ---------- drop pods ---------- */
/* where a pod `fall` (1 = top, 0 = landed) above (x, y) is drawn, and its scale; flat = the old POD_TILT line */
function podFallAt(x, y, fall) {
  if (!is25d()) { const h = fall * POD_H; FP.x = x - Math.sin(POD_TILT) * h; FP.y = y - h; FP.s = 1 + fall * 0.5; FP.h = h; return FP; }
  const f = clamp(fall, 0, 1);
  if (fallSky()) { const d = S25K.pod; return fallAt(x, y, f * d.H, d.sx, d.sy, 1); }
  return fallAt(x, y, f * POD_H, FALL.podLean, 0, 1);
}
/* the pod itself, upright, feet (the heat shield) at the origin of g. Baked sprite: draw it here instead. */
function podArt(g) {
  const c = fallSpr('pod', 40, 60, g => {
    const m = g.createLinearGradient(-13, 0, 14, 0); m.addColorStop(0, '#c3ccd2'); m.addColorStop(0.22, '#8d989f'); m.addColorStop(0.6, '#4b555d'); m.addColorStop(1, '#1d242a');
    const fin = (x0, x1, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x0, -22); g.lineTo(x1, -27); g.lineTo(x1, -14); g.lineTo(x0, -8); g.fill(); };
    fin(-9, -16, '#7f8a91'); fin(9, 16, '#20272d');
    g.fillStyle = m; g.beginPath(); g.moveTo(-8, -24); g.quadraticCurveTo(-13, -14, -13, 10); g.quadraticCurveTo(-13, 17, 0, 19); g.quadraticCurveTo(13, 17, 13, 10); g.quadraticCurveTo(13, -14, 8, -24); g.closePath(); g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(226,170,40,.95)'; g.fillRect(-14, -13, 28, 4); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(2, -13, 12, 4); // band
    g.strokeStyle = 'rgba(8,12,16,.6)'; g.lineWidth = 0.8; for (const x of [-6, 5]) { g.beginPath(); g.moveTo(x * 0.7, -24); g.quadraticCurveTo(x, -8, x, 16); g.stroke(); } g.beginPath(); g.ellipse(0, 5, 13, 4, 0, 0, Math.PI); g.stroke();
    const ht = g.createLinearGradient(0, 4, 0, 19); ht.addColorStop(0, 'rgba(255,90,20,0)'); ht.addColorStop(0.55, 'rgba(255,120,35,.75)'); ht.addColorStop(1, 'rgba(255,240,190,1)'); g.fillStyle = ht; g.fillRect(-14, 4, 28, 16); // re-entry heat
    g.restore();
    g.fillStyle = '#9aa5ac'; g.beginPath(); g.ellipse(0, -24, 8, 3.6, 0, 0, TAU); g.fill(); g.fillStyle = '#39424a'; g.beginPath(); g.ellipse(0.6, -24, 5.4, 2.3, 0, 0, TAU); g.fill();
  });
  g.drawImage(c, -20, -49, 40, 60);
}
function fallPod(x, y, fall, tint) { // drawPod in 2.5D
  if (fallSky()) return;
  fall = clamp(fall, 0, 1);
  const k = 1 - fall, gy = y + v25Lift(groundZ(x, y));
  podFallAt(x, y, fall); const px = FP.x, py = FP.y, h = FP.h;
  fallShadowAt(x, y, h); // the shadow runs in from the east and sharpens
  const w = 34 - 12 * k; ctx.globalAlpha = 0.25 + 0.55 * k; ctx.drawImage(ART.hazeDark, FP.x - w, FP.y - w, w * 2, w * 2);
  if (k > 0.5) { ctx.globalAlpha = (k - 0.5) * 1.1; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(FP.x, FP.y, 17 - 3 * k, 17 - 3 * k, 0, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (fall <= 0) return;
  ctx.strokeStyle = 'rgba(' + tint + ',' + (0.4 + 0.4 * Math.sin(G.t * 20)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, gy, 24, 0, TAU); ctx.stroke();
  const gl = 60 + 120 * k; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.1 + 0.4 * k * k; ctx.drawImage(lightSprite('255,150,70'), x - gl, gy - gl, gl * 2, gl * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; // its fire lights the ground
  const o = FAIR[FAIR.n] || (FAIR[FAIR.n] = { x: 0, y: 0, f: 0 }); FAIR.n++; o.x = px; o.y = py; o.f = fall;
}
const FAIR = []; FAIR.n = 0; // pods in the air this frame: their bodies draw after the depth queue (from fallStrikes), over rocks and units
function fallPodBody(px, py, fall) {
  const lean = Math.atan2(FALL.podLean, V25.KZ); ctx.globalCompositeOperation = 'lighter';
  ctx.save(); v25Up(ctx, px, py, 0); ctx.rotate(-lean); // from here: upright, local -y back up the fall line
  const L = 150 + fall * 160, gr = ctx.createLinearGradient(0, 0, 0, -L);
  gr.addColorStop(0, 'rgba(255,236,190,.85)'); gr.addColorStop(0.25, 'rgba(255,150,55,.55)'); gr.addColorStop(1, 'rgba(255,70,20,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-15, 2); ctx.quadraticCurveTo(-13, -L * 0.4, 0, -L); ctx.quadraticCurveTo(13, -L * 0.4, 15, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,205,.35)'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(0, -L * 0.6); ctx.lineTo(6, 0); ctx.fill();
  ctx.globalCompositeOperation = 'source-over'; podArt(ctx);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(lightSprite('255,170,80'), -30, -22, 60, 56); // the glowing shield
  ctx.globalAlpha = 1; ctx.restore(); ctx.globalCompositeOperation = 'source-over';
}
function fallPodGlow(gg, pod) { // glow map: true = done here
  if (!is25d()) return false; if (fallSky()) return true;
  podFallAt(pod.x, pod.y, pod.fall); gg.globalAlpha = 0.8; gg.drawImage(lightSprite('255,150,60'), FP.x - 26, FP.y - 26, 52, 52); return true;
}

/* ---------- the Heron ---------- */
/* flat = the old lift 0.35 h and the grow-with-height scale */
function heronAt(s) {
  const h = s.h;
  if (!is25d()) { FP.x = s.x; FP.y = s.y - h * 0.35; FP.s = 1 + h / 1500; FP.h = h; return FP; }
  let z = h; if (s.state === 'land') { const f = clamp(h / 200, 0, 1); z = 200 * f * f * (3 - 2 * f); } // it brakes into the touchdown (same moment as in the game)
  else if (s.state === 'wait') { if (s.wT === undefined) s.wT = s.t; const t = s.t - s.wT; z = 2.5 * Math.exp(-5 * t) * Math.abs(Math.sin(9 * t)); } // settles on its gear
  return fallAt(s.x, s.y, z, 0, 0, 1 / (1 + z / FALL.heronFar));
}
const HPOSE = { yaw: 0, pitch: 0, roll: 0, thrust: 0, wash: 0 };
function heronPose(s) { // what the approach line does to the airframe: turns onto the pad, banks into the turn, flares, tips its nose when it leaves
  const e = G.world.extract, P = HPOSE, d = clamp((e.y - s.y) / 500, 0, 1), sway = Math.sin(G.t * 1.7), up = s.state === 'wait' ? 0 : 1;
  heronAt(s); const h = FP.h, air = clamp(h / 40, 0, 1), go = clamp(s.t * 2.5, 0, 1); // go: spooling up to leave
  const idle = s.state === 'wait' ? Math.exp(-1.6 * (s.t - (s.wT || 0))) : 1;
  P.yaw = 0.34 * Math.sqrt(d) + 0.015 * sway * air;
  P.roll = -0.34 * Math.sin(Math.PI * Math.sqrt(d)) * up + 0.035 * Math.sin(G.t * 1.1) * air;
  P.pitch = s.state === 'approach' ? 0.05 + 0.12 * (1 - d) * clamp(d * 8, 0, 1) : s.state === 'leave' ? 0.17 * clamp(s.t, 0, 1) ** 2 : 0.05 * air;
  P.thrust = s.state === 'wait' ? 0.25 + 0.75 * idle : s.state === 'approach' ? 0.6 + 0.4 * (1 - d) ** 3 : s.state === 'leave' ? 0.25 + 0.75 * go : 1;
  P.wash = clamp(1 - h / FALL.washH, 0, 1) * (s.state === 'wait' ? 0.12 + 0.88 * idle : s.state === 'leave' ? 0.12 + 0.88 * go : 1);
  return P;
}
/* the airframe in g, upright and already scaled, origin at its middle. False = art not loaded. Baked sprite: pick the cell from
   P.yaw (and bank from P.roll) and draw it here instead. */
function heronArt(g, s, P) {
  const im = typeof pob === 'function' && pob('heron'), rp = im && pob('heronramp'); if (!rp) return false;
  const body = im.scenery || im, sil = fallSil(body, 'heron'), t = G.t;
  g.save(); g.translate(0, 9); fallAir(g, P.yaw, P.pitch, P.roll); g.drawImage(sil, -88, -70, 176, 140); g.restore(); // belly and sides
  g.save(); g.translate(0, 5); fallAir(g, P.yaw, P.pitch, P.roll); g.drawImage(sil, -88, -70, 176, 140); g.restore();
  g.save(); fallAir(g, P.yaw, P.pitch, P.roll);
  if (s.ramp > 0.01) g.drawImage(rp, -62 - 34 * s.ramp - 1, -14, 36 * s.ramp, 28);
  g.drawImage(im, -88, -70, 176, 140);
  if (Math.sin(t * 6) > 0) { g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(-66, -15, 1.1, 0, TAU); g.arc(26, -59, 1.1, 0, TAU); g.fill(); g.fillStyle = '#6aff8a'; g.beginPath(); g.arc(-66, 15, 1.1, 0, TAU); g.arc(26, 59, 1.1, 0, TAU); g.fill(); }
  g.restore(); return true;
}
/* engine wash: rings of ash (snow, earth) racing out over the ground from under the engines. Stateless (a function of G.t), front = the half nearer the camera. */
function heronWash(x, y, w, front) {
  if (w < 0.03) return;
  const n = fxOn() ? 96 : 36, pal = G.world.pal, c = hexRgb(pal.rim || pal.ground), t = G.t, e25 = earth25();
  if (!FX.smokeMask) buildBlastSprites();
  const col = 'rgb(' + (e25 ? e25.dust : c.map(v => Math.min(235, Math.round(v * 1.05 + 62)))).join(',') + ')';
  for (let i = 0; i < n; i++) {
    const q = t * 0.85 + (i % 4) / 4 + (i * 0.618 % 1) * 0.12, j = Math.floor(q), p = q - j, a = i * 2.39996 + j * 1.3, sn = Math.sin(a);
    if (sn > 0 !== front) continue;
    const r = 46 + (120 + 130 * w) * (1 - (1 - p) * (1 - p)) * (0.85 + 0.3 * (i * 0.377 % 1)), X = x + Math.cos(a) * r, Y = y + sn * r, S = (26 + 58 * p) * (0.7 + 0.3 * w);
    ctx.globalAlpha = Math.min(1, p * 5) * Math.min(1, 1.5 * (1 - p)) * 0.5 * Math.sqrt(w);
    ctx.save(); v25Up(ctx, X, Y, groundZ(X, Y) + S * 0.25 + 26 * p * p); ctx.rotate(Math.atan2(sn * V25.KY, Math.cos(a))); ctx.scale(1.9 - 0.5 * p, 0.75); // drawn out along the blast of air
    ctx.drawImage(smokeSprite(col, i % FX.smokeMask.length), -S, -S, S * 2, S * 2); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
/* with the tilted ship (07p-pods25) only the wash and the engine light on the ground are ours, one half behind the ship and one in front */
function fallWashQueue(s) {
  const w = heronPose(s).wash; if (w < 0.03) return;
  V25Q.add(v25Key(s.y - 130, 0), fallWashHalf, s, false); V25Q.add(v25Key(s.y + 130, 0), fallWashHalf, s, true);
}
function fallWashHalf(s, front) {
  const P = heronPose(s), gy = s.y + v25Lift(groundZ(s.x, s.y));
  if (!front) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 * P.wash * P.thrust; for (let sd = -1; sd <= 1; sd += 2) ctx.drawImage(lightSprite('255,150,70'), s.x - 50, gy + sd * 48 - 60, 120, 120); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  heronWash(s.x, s.y, P.wash, front);
}
function fallHeron(s) { // drawHeron in 2.5D; false = let the flat code draw it
  const sh = typeof pob === 'function' && pob('heron') && pob('heronramp') && pob('heronsh'); if (!sh) return false;
  const P = heronPose(s); heronAt(s); const x = FP.x, y = FP.y, sc = FP.s, h = FP.h, gy = s.y + v25Lift(groundZ(s.x, s.y));
  fallShadowAt(s.x, s.y, h); // the shadow races over the ground, soft while it is high, and meets the hull at touchdown
  const soft = 1 + h / 900, a = 0.95 / (1 + h / 1100);
  ctx.save(); ctx.translate(FP.x, FP.y); ctx.rotate(P.yaw); ctx.globalAlpha = a / 2;
  for (const k of [soft, soft * 0.92]) ctx.drawImage(sh.scenery || sh, -88 * k, -70 * k, 176 * k, 140 * k);
  ctx.restore(); ctx.globalAlpha = 1;
  const w = P.wash; heronWash(s.x, s.y, w, false);
  if (w > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 * w * P.thrust; for (let sd = -1; sd <= 1; sd += 2) ctx.drawImage(lightSprite('255,150,70'), s.x - 50, gy + sd * 48 - 60, 120, 120); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } // engine light on the ground
  ctx.save(); v25Up(ctx, x, y, 0); ctx.scale(sc, sc);
  ctx.globalCompositeOperation = 'lighter'; // thrust, straight down from the nacelles, behind the hull
  for (let sd = -1; sd <= 1; sd += 2) {
    ctx.save(); fallAir(ctx, P.yaw, P.pitch, P.roll); const m = ctx.getTransform(); ctx.restore(); const b = ctx.getTransform(), S = Math.hypot(b.a, b.b) || 1;
    const ex = (m.a * 14 + m.c * sd * 48 + m.e - b.e) / S, ey = (m.b * 14 + m.d * sd * 48 + m.f - b.f) / S, L = Math.min(18 + 62 * P.thrust, 8 + h * V25.KZ + 6) * (0.92 + 0.08 * Math.sin(G.t * 70 + sd));
    const gr = ctx.createLinearGradient(0, ey, 0, ey + L + 8); gr.addColorStop(0, 'rgba(255,236,200,.95)'); gr.addColorStop(0.35, 'rgba(255,150,60,.7)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(ex - 8, ey); ctx.quadraticCurveTo(ex - 7, ey + L * 0.5, ex, ey + L + 8); ctx.quadraticCurveTo(ex + 7, ey + L * 0.5, ex + 8, ey); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over'; heronArt(ctx, s, P);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.4 * P.thrust; fallAir(ctx, P.yaw, P.pitch, P.roll);
  const es = 20 + 16 * P.thrust; for (let sd = -1; sd <= 1; sd += 2) ctx.drawImage(lightSprite('255,160,70'), 10 - es / 2, sd * 48 - es / 2, es, es);
  ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  heronWash(s.x, s.y, w, true); return true;
}
function fallHeronGlow(gg, s) { // glow map: true = done here
  if (!is25d()) return false;
  const P = heronPose(s); heronAt(s); gg.save(); v25Up(gg, FP.x, FP.y, 0); gg.scale(FP.s, FP.s); fallAir(gg, P.yaw, P.pitch, P.roll); pobGlow(gg, 'heronglow', '255,150,70', 0.4 + 0.2 * P.thrust, 0, 0, 176, 140);
  gg.globalAlpha = 0.25 + 0.2 * P.thrust; for (let sd = -1; sd <= 1; sd += 2) gg.drawImage(lightSprite('255,170,80'), -12, sd * 48 - 22, 44, 44); gg.restore(); return true;
}

/* ---------- jets ---------- */
/* where the jet is drawn; flat = its place along its run */
function jetDist25(j) { return -1400 + (j.t / j.max + FALL.jetLead / 0.9) * 2800; } // along its flight line, a little ahead of the game clock
function jetAt(j) {
  const v = is25d(), dist = v ? jetDist25(j) : -1400 + j.t / j.max * 2800, x = j.x + Math.cos(j.ang) * dist, y = j.y + Math.sin(j.ang) * dist;
  if (v) return fallAt(x, y, FALL.jetH, 0, 0, 1); FP.x = x; FP.y = y; FP.s = 1; FP.h = 0; return FP;
}
/* the jet in g, upright, origin at its middle. Baked sprite: pick the cell from ang and draw it here instead. */
function jetArt(g, ang, roll) {
  g.save(); fallAir(g, ang, 0, roll);
  if (typeof pvOk === 'function' && pvOk('v-jet')) { const i = pIdx(ang); g.rotate(-i / 32 * TAU); pvCell(g, 'v-jet', i, 0, 0, 100); }
  else { g.fillStyle = '#c8d0d8'; jetShape(); }
  g.restore();
}
function fallJet(j, vis) { // a jet at altitude, its shadow far off to the side on the ground
  jetAt(j); const x = FP.x, y = FP.y, gx = x, gyy = y - v25Lift(FALL.jetH + groundZ(x, y)); fallShadowAt(gx, gyy, FALL.jetH); const sx = FP.x, sy = FP.y;
  const painted = typeof pvOk === 'function' && pvOk('v-jet'), i = painted ? pIdx(j.ang) : 0, roll = 0.16;
  if (vis(sx, sy, 80)) {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(j.ang); ctx.globalAlpha = 0.42;
    const sh = painted && pvSil('v-jet', i, '#000'); if (sh) { ctx.rotate(-i / 32 * TAU); ctx.drawImage(sh, -52, -52, 104, 104); } else { ctx.fillStyle = '#000'; jetShape(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (!vis(x, y, 520)) return;
  ctx.save(); v25Up(ctx, x, y, 0);
  ctx.save(); fallAir(ctx, j.ang, 0, roll); ctx.globalCompositeOperation = 'lighter';
  for (const w of [-37, 37]) { const g = ctx.createLinearGradient(-14, 0, -420, 0); g.addColorStop(0, 'rgba(225,235,245,.5)'); g.addColorStop(1, 'rgba(225,235,245,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-14, w - 1); ctx.lineTo(-420, w); ctx.lineTo(-14, w + 1); ctx.fill(); } // wingtip vapour
  for (const w of [-4, 4]) { const L = 120 + Math.random() * 14, g = ctx.createLinearGradient(-38, 0, -38 - L, 0); g.addColorStop(0, 'rgba(255,244,214,1)'); g.addColorStop(0.25, 'rgba(255,165,75,.7)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-36, w - 3); ctx.lineTo(-38 - L, w); ctx.lineTo(-36, w + 3); ctx.fill(); } // afterburner
  ctx.restore(); jetArt(ctx, j.ang, roll); ctx.restore();
}
function fallJetGlow(gg, j, vis) { // glow map: true = done here
  if (!is25d()) return false; jetAt(j); if (!vis(FP.x, FP.y, 60) || !(typeof pvOk === 'function' && pvOk('v-jet'))) return true;
  const c = pTint('v-jetg', '255,150,60'); if (!c) return true; gg.save(); v25Up(gg, FP.x, FP.y, 0); fallAir(gg, j.ang, 0, 0.16); const i = pIdx(j.ang); gg.rotate(-i / 32 * TAU); gg.globalAlpha = 0.9; pvCell(gg, 'v-jet', i, 0, 0, 100, c); gg.restore(); return true;
}

/* ---------- orbital shells, bombs, meteors ---------- */
/* a jet strike's bomb belongs to the jet that passes over its target as it lands. Worked out once per strike, on its first frame:
   s.jb = where the jet lets go of it, relative to the target, or null (an orbital shell). */
function strikeJet(s) {
  if (s.jb !== undefined) return s.jb;
  s.jb = null;
  if (!s.meteor) for (const j of G.jets) {
    const c = Math.cos(j.ang), n = Math.sin(j.ang), dx = s.x - j.x, dy = s.y - j.y, o = dx * c + dy * n, side = dy * c - dx * n, late = s.t - ((o + 1400) / 2800 * j.max - j.t);
    if (Math.abs(side) > 230 || Math.abs(late) > 0.2) continue;
    const back = 2800 / j.max * (late + FALL.jetLead * j.max / 0.9 - FALL.bombT); s.jb = { x: c * back + n * side, y: n * back - c * side }; break;
  }
  return s.jb;
}
/* for 08h's g25Queue: `!fallOwns(s)` leaves a jet's bombs to this file, so they come off the jet on the WebGL renderer too. Asking marks the
   strike as ours; until 08h asks, it draws them itself and we stay out of it. */
function fallOwns(s) { return (s.own = !!strikeJet(s)); }
/* where an incoming (non-meteor) shell or bomb is; flat = the old streak off to the upper right */
function strikeHeadAt(s) {
  if (!is25d()) { const k = s.t / 0.3, h = k * 380; FP.x = s.x + h * 0.25; FP.y = s.y - h; FP.s = 1; FP.h = h; return FP; }
  if (fallSky() && !s.own) { const d = s.r >= 140 ? S25K.bomb : S25K.shell; return fallAt(s.x, s.y, clamp(s.t / (s.r >= 140 ? 0.5 : 0.32), 0, 1) * d.H, d.sx, d.sy, 1); }
  const b = strikeJet(s);
  if (b) { const k = clamp(s.t / FALL.bombT, 0, 1), u = 1 - k; return fallAt(s.x + b.x * k, s.y + b.y * k, FALL.jetH * (1 - u * u), 0, 0, 1); } // level at first, then steeper and steeper
  const d = FALL.shell; return fallAt(s.x, s.y, clamp(s.t / FALL.shellT, 0, 1) * d.H, d.sx, d.sy, 1);
}
function bombArt(g, big) { // nose +x
  const c = fallSpr('bomb', 30, 14, g => { const m = g.createLinearGradient(0, -4, 0, 5); m.addColorStop(0, '#aeb6b4'); m.addColorStop(0.4, '#5b645f'); m.addColorStop(1, '#1c211f'); g.fillStyle = '#3a413e'; g.beginPath(); g.moveTo(-13, -6); g.lineTo(-6, 0); g.lineTo(-13, 6); g.lineTo(-10, 0); g.fill();
    g.fillStyle = m; g.beginPath(); g.moveTo(-9, -2); g.quadraticCurveTo(2, -6, 13, 0); g.quadraticCurveTo(2, 6, -9, 2); g.fill(); g.fillStyle = '#e0a92c'; g.fillRect(4, -3.4, 2, 6.8); });
  const k = big ? 2 : 1; g.drawImage(c, -15 * k, -7 * k, 30 * k, 14 * k);
}
function fallStrikes(vis) { // the "incoming ordnance" loop of draw()
  for (let i = 0; i < FAIR.n; i++) fallPodBody(FAIR[i].x, FAIR[i].y, FAIR[i].f); FAIR.n = 0;
  const sky = fallSky();
  for (const s of G.strikes) {
    if (sky && !s.own) continue;
    const b = strikeJet(s), T = b ? FALL.bombT : FALL.shellT;
    if (s.meteor || s.t > T || s.t <= 0 || !vis(s.x, s.y, 900)) continue;
    const k = s.t / T, q = 1 - k, big = s.r >= 100, gy = s.y + v25Lift(groundZ(s.x, s.y));
    strikeHeadAt(s); const x = FP.x, y = FP.y, h = FP.h;
    if (b) { // a bomb off a jet: solid, nose along its fall, shadow running in under it
      fallShadowAt(s.x + b.x * k, s.y + b.y * k, h); ctx.fillStyle = 'rgba(0,0,0,' + (0.15 + 0.4 * q) + ')'; ctx.beginPath(); ctx.ellipse(FP.x, FP.y, big ? 15 : 7, big ? 11 : 5, 0, 0, TAU); ctx.fill();
      const vx = -b.x, vy = -b.y * V25.KY + FALL.jetH * 2 * q * V25.KZ, a = Math.atan2(vy, vx), L = big ? 90 : 55;
      ctx.save(); v25Up(ctx, x, y, 0); ctx.rotate(a);
      const g = ctx.createLinearGradient(0, 0, -L, 0), hot = !!s.fire; g.addColorStop(0, hot ? 'rgba(255,170,70,.6)' : 'rgba(215,215,210,.38)'); g.addColorStop(1, hot ? 'rgba(255,90,20,0)' : 'rgba(200,200,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-4, -2.5); ctx.lineTo(-L, 0); ctx.lineTo(-4, 2.5); ctx.fill(); bombArt(ctx, big); ctx.restore(); continue;
    }
    ctx.fillStyle = 'rgba(0,0,0,' + (0.42 * q) + ')'; ctx.beginPath(); ctx.arc(s.x, gy, 4 + s.r * 0.3 * q, 0, TAU); ctx.fill();
    const d = FALL.shell; ctx.globalCompositeOperation = 'lighter'; const gl = s.r * (0.5 + q); ctx.globalAlpha = 0.5 * q * q; ctx.drawImage(lightSprite('255,150,70'), s.x - gl, gy - gl, gl * 2, gl * 2); ctx.globalAlpha = 1;
    fallStreak(x, y, Math.atan2(d.sx, d.sy * V25.KY + V25.KZ), 260, big ? 13 : 8, big ? 64 : 42);
  }
}
/* a white-hot body with its trail back up the fall line (lean from vertical, to the left) */
function fallStreak(x, y, lean, L, w, glow) {
  ctx.save(); v25Up(ctx, x, y, 0); ctx.rotate(-lean); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, 0, 0, -L); g.addColorStop(0, 'rgba(255,200,120,.95)'); g.addColorStop(0.2, 'rgba(255,140,55,.6)'); g.addColorStop(1, 'rgba(255,70,20,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(0, -L); ctx.lineTo(w / 2, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,225,.95)'; ctx.beginPath(); ctx.moveTo(-w * 0.22, 0); ctx.lineTo(0, -L * 0.4); ctx.lineTo(w * 0.22, 0); ctx.arc(0, 0, w * 0.3, 0, Math.PI); ctx.fill();
  ctx.drawImage(lightSprite('255,200,130'), -glow / 2, -glow / 2, glow, glow);
  ctx.restore(); ctx.globalCompositeOperation = 'source-over';
}
function meteorAt(s) { // burning rock head; flat = the old line from the upper left
  const k = s.t / FALL.meteorT;
  if (!is25d()) { FP.x = s.x - 260 * k; FP.y = s.y - 420 * k; FP.s = 1; FP.h = 420 * k; return FP; }
  const d = FALL.meteor; return fallAt(s.x, s.y, k * d.H, d.sx, d.sy, 1);
}
function fallMeteor(s) { // the meteor of the warning loop
  if (fallSky()) return;
  const q = 1 - s.t / FALL.meteorT, d = FALL.meteor, gy = s.y + v25Lift(groundZ(s.x, s.y)); meteorAt(s); const x = FP.x, y = FP.y;
  ctx.fillStyle = 'rgba(0,0,0,' + (0.5 * q * q) + ')'; ctx.beginPath(); ctx.arc(s.x, gy, 10 + 18 * q, 0, TAU); ctx.fill();
  fallStreak(x, y, Math.atan2(d.sx, d.sy * V25.KY + V25.KZ), 260, 30, 90);
  const c = fallSpr('rock', 40, 40, g => { const m = g.createRadialGradient(-5, -6, 2, 0, 0, 18); m.addColorStop(0, '#8a7566'); m.addColorStop(0.6, '#3d322c'); m.addColorStop(1, '#1a1412'); g.fillStyle = m; g.beginPath(); for (let i = 0; i < 17; i++) { const a = i / 17 * TAU, r = 15 + 1.8 * Math.sin(i * 1.9); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    g.strokeStyle = 'rgba(255,150,50,.9)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-10, 3); g.lineTo(-2, 0); g.lineTo(3, 8); g.moveTo(-2, 0); g.lineTo(5, -9); g.stroke(); });
  ctx.save(); v25Up(ctx, x, y, 0); ctx.rotate(G.t * 5 + s.x); ctx.drawImage(c, -20, -20, 40, 40); ctx.restore();
}
