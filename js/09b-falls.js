/* 2.5D falling things: drop pods, the Heron, orbital ordnance, jet strikes and meteors, staged for the pitched camera.
   Only active when is25d() (01b-view25d.js). With the switch off every helper here returns the exact numbers the flat game
   always used, so the hooks in 07h, 07i, 07j, 08-fx and 09-render change nothing.
   Gameplay is untouched: landing times and positions still come from G.pods / p.dropT / G.strikes / updateHeron; this file
   only decides where on screen a thing that is still in the air is drawn and how big.
   Staging: things come from far up the view axis, so on screen they barely drift (FALL.mix of their real lift is folded into
   the view axis) and grow from small to full size with a perspective-like 1 / (1 + h / D) scale. Shadows land on the ground,
   offset along the sun (V25.sun) and grow and sharpen as the height drops.
   Heights become screen offsets through fallUp(h) = v25Lift(h). If the base 2.5D camera ends up squashing the world context
   vertically by ky, set V25.ctxKy = ky and the offsets stay in screen-plane units. */
const FALL = {
  mix: 0.8,      // share of a pod's lift folded into the view axis (1 = falls exactly toward the camera, no drift)
  podD: 260,     // pod scale = 1 / (1 + h / podD): ~0.29 at POD_H
  podSun: 0.25,  // pod shadow slides in along the sun from this share of its full sun offset
  heronD: 900,   // Heron scale while high
  heronMix: 0.5, // Heron keeps half its lift on screen (it flies in, it doesn't just drop)
  jetH: 240,     // jet altitude
  shellT: 0.45,  // seconds of visible fall for orbital shells
  bombT: 0.07,   // a jet's bomb leaves the jet just before it passes over (jetT lands it 0.04 s after)
  meteorT: 0.9,
  sunK: 0.45     // sun shadow length per unit of height (the flat game's 0.3 / 0.4 offsets)
};
const FP = { x: 0, y: 0, s: 1, h: 0 }; // shared result of the *At helpers (no allocations)
const FSUN = { x: 0.3, y: 0.4 };       // ground shadow offset per unit of height, from V25.sun
(function () { const s = V25.sun, z = Math.max(0.2, s[2]); FSUN.x = -s[0] / z * FALL.sunK; FSUN.y = -s[1] / z * FALL.sunK; })();
function fallUp(h) { return v25Lift(h) / (V25.ctxKy || 1); }
function fallWin() { return is25d() ? FALL.shellT : 0.3; }
function jetUp() { return is25d() ? fallUp(FALL.jetH) : 0; }

/* ---------- drop pods ---------- */
/* where a pod `fall` (1 = top, 0 = landed) above (x, y) is drawn, and its scale; flat = the old POD_TILT line */
function podFallAt(x, y, fall) {
  if (!is25d()) { const h = fall * POD_H; FP.x = x - Math.sin(POD_TILT) * h; FP.y = y - h; FP.s = 1 + fall * 0.5; FP.h = h; return FP; }
  const f = clamp(fall, 0, 1), h = f * POD_H, up = fallUp(h) * (1 - FALL.mix);
  FP.x = x - Math.sin(POD_TILT) * up; FP.y = y - up; FP.s = 1 / (1 + h / FALL.podD); FP.h = h; return FP;
}
function fallPod(x, y, fall, tint) { // replaces drawPod in 2.5D
  fall = clamp(fall, 0, 1);
  const k = 1 - fall; podFallAt(x, y, fall); const px = FP.x, py = FP.y, s = FP.s, h = FP.h;
  // shadow: slides in along the sun, grows and sharpens
  const so = h * FALL.podSun, shx = x + FSUN.x * so, shy = y + FSUN.y * so, sw = 6 + k * 26, shh = 5 + k * 18;
  ctx.globalAlpha = 0.08 + k * 0.5; ctx.drawImage(ART.hazeDark, shx - sw, shy - shh, sw * 2, shh * 2);
  if (k > 0.6) { ctx.globalAlpha = (k - 0.6) / 0.4 * 0.5; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(shx + 2, shy + 3, 4 + 12 * k, 3 + 9 * k, 0, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (fall <= 0) return;
  ctx.strokeStyle = 'rgba(' + tint + ',' + (0.4 + 0.4 * Math.sin(G.t * 20)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.stroke();
  // re-entry trail back up the approach: long and thin while far, short and fat at the end
  const tx = -Math.sin(POD_TILT) * 0.5, ty = -1, L = 70 + fall * 260, wd = 3 + 15 * s;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const gr = ctx.createLinearGradient(px, py, px + tx * L, py + ty * L);
  gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(0.3, 'rgba(255,150,50,.55)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.strokeStyle = gr; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + tx * L, py + ty * L); ctx.stroke();
  ctx.lineWidth = Math.max(1.5, wd * 0.3); ctx.stroke(); ctx.lineCap = 'butt';
  const gs = 26 + 46 * s + 26 * fall; ctx.globalAlpha = 0.45 + 0.35 * fall; // heat glow, hottest high up
  ctx.drawImage(lightSprite('255,170,80'), px - gs / 2, py - gs / 2, gs, gs); ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (fall < 0.14) for (let gi = 3; gi >= 1; gi--) { // motion streak: the last few positions, fading
    podFallAt(x, y, fall + gi * 0.035); ctx.globalAlpha = 0.24 - gi * 0.05; podBody(FP.x, FP.y, FP.s);
  }
  ctx.globalAlpha = 1; podBody(px, py, s);
  if (fall > 0.05) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, fall * 1.6) * 0.3; const hs = 22 * s; ctx.drawImage(lightSprite('255,190,110'), px - hs, py - hs, hs * 2, hs * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
}

/* ---------- the Heron ---------- */
function heronAt(s) { // body centre and scale; flat = the old lift 0.35 h and the grow-with-height scale
  const h = s.h;
  if (!is25d()) { FP.x = s.x; FP.y = s.y - h * 0.35; FP.s = 1 + h / 1500; FP.h = h; return FP; }
  FP.x = s.x; FP.y = s.y - fallUp(h) * FALL.heronMix; FP.s = 1 / (1 + h / FALL.heronD); FP.h = h; return FP;
}
function fallHeron(s) { // painted Heron, coming down out of the view axis; false = let the flat code draw it
  const im = typeof pob === 'function' && pob('heron'), sh = im && pob('heronsh'), rp = sh && pob('heronramp'); if (!rp) return false;
  heronAt(s); const x = FP.x, y = FP.y, sc = FP.s, h = FP.h, ss = 1 + h / 1500;
  ctx.globalAlpha = clamp(0.62 - h / 1400, 0.14, 0.62); // shadow sweeps in along the sun, sharpening as it drops
  ctx.drawImage(sh, s.x + FSUN.x * h - 88 * ss, s.y + FSUN.y * h + 6 - 70 * ss, 176 * ss, 140 * ss); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  if (s.ramp > 0.01) ctx.drawImage(rp, -62 - 34 * s.ramp - 1, -14, 36 * s.ramp, 28);
  ctx.drawImage(im, -88, -70, 176, 140);
  if (Math.sin(G.t * 6) > 0) { ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(-66, -15, 0.9, 0, TAU); ctx.arc(26, -59, 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = '#6aff8a'; ctx.beginPath(); ctx.arc(-66, 15, 0.9, 0, TAU); ctx.arc(26, 59, 0.9, 0, TAU); ctx.fill(); }
  ctx.globalCompositeOperation = 'lighter'; const k = 0.6 + 0.4 * Math.min(1, h / 120), es = 32 + 26 * Math.min(1, h / 300);
  ctx.globalAlpha = k; for (let sd = -1; sd <= 1; sd += 2) ctx.drawImage(lightSprite('255,160,70'), 10 - es / 2, sd * 48 - es / 2, es, es);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.restore(); return true;
}

/* ---------- orbital shells, bombs, meteors ---------- */
function strikeJet(s) { // a jet strike's bomb: some jet passes within 420 of it
  for (const j of G.jets) { const dist = -1400 + j.t / j.max * 2800, jx = j.x + Math.cos(j.ang) * dist, jy = j.y + Math.sin(j.ang) * dist;
    if (Math.abs(jx - s.x) + Math.abs(jy - s.y) < 900 && Math.abs(Math.cos(j.ang) * (s.y - j.y) - Math.sin(j.ang) * (s.x - j.x)) < 420) return true; }
  return false;
}
function strikeTop() { return G.cam.y - VH / 2 / SCALE - 40; }
/* where an incoming (non-meteor) shell's head is; flat = the old streak off to the upper right */
function strikeHeadAt(s) {
  if (!is25d()) { const k = s.t / 0.3, h = k * 380; FP.x = s.x + h * 0.25; FP.y = s.y - h; FP.s = 1; FP.h = h; return FP; }
  if (s.jb === undefined) s.jb = strikeJet(s);
  const k = clamp(s.t / (s.jb ? FALL.bombT : FALL.shellT), 0, 1);
  if (s.jb) { FP.h = FALL.jetH * k; FP.y = s.y - fallUp(FP.h); }
  else { const top = strikeTop(); FP.h = k * 900; FP.y = s.y - Math.max(0, s.y - top) * k; }
  FP.x = s.x; FP.s = 1 - 0.7 * k; return FP;
}
function fallStrikes(vis) { // replaces the flat "incoming ordnance" loop in draw()
  const go = ctx.globalCompositeOperation;
  for (const s of G.strikes) {
    if (s.meteor || s.t > FALL.shellT || s.t <= 0 || !vis(s.x, s.y, 260)) continue;
    if (s.jb === undefined) s.jb = strikeJet(s);
    if (s.jb && s.t > FALL.bombT) continue;
    const k = s.t / (s.jb ? FALL.bombT : FALL.shellT), q = 1 - k; strikeHeadAt(s); const hx = FP.x, hy = FP.y, sz = FP.s, big = s.r >= 100;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.42 * q) + ')'; ctx.beginPath(); ctx.ellipse(s.x + FSUN.x * FP.h * 0.1, s.y + FSUN.y * FP.h * 0.1, 3 + s.r * 0.35 * q, 2 + s.r * 0.25 * q, 0, 0, TAU); ctx.fill();
    if (!s.jb) drawBeam(s.x, s.y, big ? '255,90,60' : '255,170,90', (big ? 0.55 : 0.3) * (0.3 + 0.7 * q)); // the light column down the view axis
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    const L = s.jb ? 40 + 60 * k : Math.min(hy - strikeTop() + 40, 120 + 260 * k), w = (big ? 9 : 5) * (0.5 + sz);
    ctx.strokeStyle = 'rgba(255,170,80,.5)'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(hx, hy - L); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = w * 0.35; ctx.beginPath(); ctx.moveTo(hx, hy - L * 0.45); ctx.lineTo(hx, hy); ctx.stroke();
    const gs = (big ? 60 : 30) * (0.5 + sz); ctx.drawImage(lightSprite('255,200,130'), hx - gs / 2, hy - gs / 2, gs, gs);
    ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
  }
}
function meteorAt(s) { // burning rock head; flat = the old line from the upper left
  const k = s.t / FALL.meteorT;
  if (!is25d()) { FP.x = s.x - 260 * k; FP.y = s.y - 420 * k; FP.s = 1; FP.h = 420 * k; return FP; }
  const h = k * 700, up = fallUp(h) * 0.45;
  FP.x = s.x - up * 0.35; FP.y = s.y - up; FP.s = 1 / (1 + h / 260); FP.h = h; return FP;
}
function fallMeteor(s) { // replaces the flat meteor streak (inside the warning loop)
  const k = s.t / FALL.meteorT, q = 1 - k; meteorAt(s); const hx = FP.x, hy = FP.y, sz = FP.s, h = FP.h;
  ctx.fillStyle = 'rgba(0,0,0,' + (0.45 * q * q) + ')'; ctx.beginPath(); ctx.ellipse(s.x + FSUN.x * h * 0.08, s.y + FSUN.y * h * 0.08, 4 + 26 * q, 3 + 18 * q, 0, 0, TAU); ctx.fill();
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const L = 90 + 200 * k, dx = -0.33, dy = -0.94;
  ctx.strokeStyle = 'rgba(255,150,60,.55)'; ctx.lineWidth = 3 + 9 * sz; ctx.beginPath(); ctx.moveTo(hx + dx * L, hy + dy * L); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,235,190,.8)'; ctx.lineWidth = 1 + 3 * sz; ctx.beginPath(); ctx.moveTo(hx + dx * L * 0.4, hy + dy * L * 0.4); ctx.lineTo(hx, hy); ctx.stroke();
  const gs = 30 + 50 * sz; ctx.drawImage(lightSprite('255,170,80'), hx - gs / 2, hy - gs / 2, gs, gs);
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
  ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.arc(hx, hy, 2 + 6 * sz, 0, TAU); ctx.fill();
}

/* ---------- jets ---------- */
function fallJet(j, x, y, vis) { // jet at altitude: shadow on the ground along the sun, the jet lifted
  const H = FALL.jetH, sx = x + FSUN.x * H, sy = y + FSUN.y * H, ly = y - fallUp(H);
  if (!vis(x, y, 320) && !vis(x, ly, 200)) return;
  const painted = typeof pvOk === 'function' && pvOk('v-jet');
  if (painted) {
    const i = pIdx(j.ang), sh = pvSil('v-jet', i, '#000');
    if (sh) { ctx.save(); ctx.translate(sx, sy); ctx.rotate(j.ang - i / 32 * TAU); ctx.globalAlpha = 0.22; ctx.drawImage(sh, -50, -50, 100, 100); ctx.restore(); ctx.globalAlpha = 1; }
    pvRot(ctx, 'v-jet', x, ly, j.ang, 0, 0, 1);
    const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(x, ly); ctx.rotate(j.ang);
    ctx.fillStyle = 'rgba(255,170,80,.85)';
    for (let sd = -4; sd <= 4; sd += 8) { ctx.beginPath(); ctx.moveTo(-41, sd - 2.2); ctx.lineTo(-64 - Math.random() * 8, sd); ctx.lineTo(-41, sd + 2.2); ctx.closePath(); ctx.fill(); }
    ctx.restore(); ctx.globalCompositeOperation = go;
  } else {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(j.ang); ctx.fillStyle = 'rgba(0,0,0,.22)'; jetShape(); ctx.restore();
    ctx.save(); ctx.translate(x, ly); ctx.rotate(j.ang); ctx.fillStyle = '#c8d0d8'; jetShape(); ctx.restore();
  }
}
