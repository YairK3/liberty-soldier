/* Surety: drawing for both views (docs/aaa/enemy-surety.md). One model, two bakes: su-* in assets/painted/p25 for the tilted camera (set
   `surety` of 07p-player25, loaded only while V25.on and specialOn) and sut-* in assets/painted/sut, the same parts from straight above for
   the top-down game. Both use the pl25 layout: cells [x, y, w, h, ax, ay] at ppu px per unit. Legs, body and shield are separate sheets, so
   the shield is drawn before or after the body by facing, swings aside in a stun, rises for the slam and jolts when it is hit. */
const SUTOP = { at: {}, ready: false, K: 1.12 }; // K: the top-down game draws its units a little larger than they are
const SU_U = TI25_U.surety = { r0: 18, legs: 'su-legs', body: 'su-body', dead: 'su-dead', top: 88, mid: 46 }; // wrecks, stray bolts and lights through 07s
const suretyTopOn = () => !V25.on && SUTOP.ready && paintOn();
function suretyTopLoad() { // called by the registry's start hook (04o): only on missions with Sureties
  if (V25.on || !paintOn() || !specialOn(G.world, 'surety')) return;
  if (!SUTOP.wait) SUTOP.wait = fetch(PAINT.base + 'sut/surety.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { if (m) { SUTOP.at = m; SUTOP.ready = true; suretyTopWarm(); } }).catch(() => {}); else suretyTopWarm();
}
function suretyTopWarm() { for (const n in SUTOP.at) { pimg('sut/' + n); if (SUTOP.at[n].layers.includes('s')) pimg('sut/' + n + '-s'); } }

/* ---------- the pose, shared by both views ---------- */
const SUPOSE = { body: '', b: 0, bz: 0, sh: -1, sa: 0, fx: 0, fz: 0, f: 0, L: null, jx: 0, jy: 0, hot: 0 };
function suretyPose(a) {
  const P = SUPOSE, S = SURETY, k = a.r / SU_U.r0, st = a.state, L = P.L = ti25Gait(a, SU_U), J = bugJolt(a, a.r), D = a.suD || 0; P.jx = J.x; P.jy = J.y; P.hot = 0;
  P.f = L.mv < 0.3 ? 8 : ((Math.round(L.dist / 24 * 4) % 8) + 8) % 8; P.bz = SU_BOB[P.f] * k; P.b = 0; P.sh = -1; P.fx = P.fz = 0; P.sa = a.ang;
  if (a.suB) { P.body = st === 3 ? 'raise' : st === 4 || st === 0 && a.atkT > 1 ? 'strike' : 'baton'; P.b = st === 4 ? 5 : 0; P.hot = st === 3 || st === 4 ? 1 : 0;
    if (a.stun > 0) { P.bz -= 3 * k; P.jx += Math.sin(G.t * 9 + a.leg) * 1.4; } return P; } // dazed: sags and sways
  const lift = a.suL || 0; P.sh = suretyStage(a); P.body = 'guard';
  if (st === 1 || lift > 0.45 && st !== 5) { P.body = lift > 0.3 ? 'heave' : 'guard'; P.b = -3 * lift; }
  if (st === 5 || st === 6 && a.stT > S.REST - 0.28) { P.body = 'shove'; P.b = 4; }
  const out = st === 5 ? clamp((S.SHOVE - a.stT) / 0.07, 0, 1) : st === 6 ? clamp((a.stT - S.REST + 0.38) / 0.2, 0, 1) : 0;
  P.fx = (3 * lift + 14 * out - (a.suFl || 0) * 22) * k; P.fz = (15 * lift * (1 - out) + 2 * out - 4 * D) * k + P.bz * 0.7; P.sa = a.ang - 0.95 * D; // a stun lets the slab swing off to its left
  return P;
}
const SU_BOB = [-2, -0.9, 0.5, -0.6, -2, -0.9, 0.5, -0.6, -1.4]; // as baked
const suretyCell = (m, a) => { const p = m.poses[SUPOSE.body]; return p[0] + pl25Yaw(a.ang, p[1]); };

/* ---------- 2.5D ---------- */
function suretyPick(a) { return ti25On() && pl25Ok('su-legs', 'su-body', 'su-shield') ? drawSurety25 : null; }
function surety25(a) {
  const P = PL25, k0 = a.r / SU_U.r0, z = ti25Lift(a), Q = suretyPose(a), rise = !a.dropIn && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1, k = k0 * (0.6 + 0.4 * rise), M = P.meta;
  const c = Math.cos(a.ang), s = Math.sin(a.ang), i = pl25Yaw(Q.sa, 32), front = Math.sin(Q.sa) > -0.05;
  if (ti25Fall(a) > 1 && !P.shade) ti25Jet(a.x, a.y + mc25Up(a.x, a.y, z), a.r);
  pl25Begin(a.x, a.y, z); pl25Fade(Q.L, a.x, a.y, a.r, SU_U.top * k); P.a *= rise;
  const body = () => { P.fl = Math.min(0.75, (a.flash || 0) * 8); P.ga = 0.8; P.z = z; pl25Cell('su-legs', Q.f * 16 + pl25Yaw(Q.L.a, 16), Q.jx * 0.4, Q.jy * 0.4, 0, null, k);
    P.z = z + Q.bz; P.ga = Q.hot ? 1 : 0.85; pl25Cell('su-body', suretyCell(M['su-body'], a), Q.jx + c * Q.b * k, Q.jy + s * Q.b * k, 0, null, k); P.z = z; };
  const slab = () => { if (Q.sh < 0) return; P.fl = Math.min(0.8, (a.suFl || 0) * 7); P.ga = Q.sh === 2 ? 0.8 + 0.3 * Math.sin(G.t * 17 + a.leg) : Q.sh ? 0.8 : 0.65; pl25Cell('su-shield', Q.sh * 32 + i, Q.jx * 0.7 + c * Q.fx, Q.jy * 0.7 + s * Q.fx, Q.fz, null, k); };
  if (front) { body(); slab(); } else { slab(); body(); }
  P.fl = 0;
  if (!P.shade) {
    const m = M['su-body']; pl25Lamp(a.ang, [m.core[0] * k, 0, m.core[2] * k], '255,130,50', 15 * k, (s < 0.2 ? 0.5 : 0) + 0.14 * Math.sin(G.t * 5 + a.leg)); // the weak spot on its back
    if (Q.sh >= 0 && a.state === 1) for (const y of [-12, 0, 12]) if (s > -0.2) pl25Lamp(a.ang, [24 * k + Q.fx, y * k, 63 * k + Q.fz], '255,60,35', 8 * k, 0.7 + 0.3 * Math.sin(G.t * 34)); // the slit flares before the slam
    if (a.suB && a.state === 4) suretySwipe(a.ang, k, true, clamp(a.stT / SURETY.BAT_SWING, 0, 1));
    if (a.burn > 0 || a.slow > 0) { const w = a.r * 2.1, y = -(z + SU_U.mid * k) * V25.KZ, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + a.leg * 7) : 0.28; ctx.drawImage(lightSprite(a.burn > 0 ? '255,120,30' : '120,220,70'), -w, y - w, w * 2, w * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go; }
  }
  pl25End(); if (!P.shade) ti25Marks(a, z, SU_U.top * k0);
}
function drawSurety25(a) { if (!pl25Hook(surety25, a)) (a.air ? drawAir25 : drawAlien)(a); }
pl25Shadows('drawSurety25');
function suretySwipe(an, k, tilt, f) { // the baton's hot trail across its front
  const go = ctx.globalCompositeOperation, r = 44 * k, x0 = 0, y0 = tilt ? -34 * k * V25.KZ : 0, ky = tilt ? V25.KY : 1, a0 = an + 1.15 - (1 - f) * 0.5; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const [w, c] of [[9, 'rgba(255,110,40,' + 0.35 * f + ')'], [2.6, 'rgba(255,225,180,' + 0.85 * f + ')']]) { ctx.lineWidth = w * k; ctx.strokeStyle = c; ctx.beginPath(); for (let i = 0; i <= 10; i++) { const b = a0 - i / 10 * 1.7, x = x0 + Math.cos(b) * r, y = y0 + Math.sin(b) * r * ky; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}

/* ---------- top-down ---------- */
function suTop(name, i, x, y, k, fl, sh) { // one cell, upright: shading is baked for each heading, so nothing turns on screen
  const A = SUTOP.at[name], im = A && pimg('sut/' + name + (sh ? '-s' : '')); if (!im) return; const c = (sh ? A.scells : A.cells)[i]; if (!c || c[2] < 3) return;
  const s = k / (sh ? A.sppu : A.ppu), X = x - c[4] * s, Y = y - c[5] * s; ctx.drawImage(im, c[0], c[1], c[2], c[3], X, Y, c[2] * s, c[3] * s);
  if (fl > 0 && !sh) { const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * Math.min(1, fl); ctx.drawImage(im, c[0], c[1], c[2], c[3], X, Y, c[2] * s, c[3] * s); ctx.globalCompositeOperation = go; ctx.globalAlpha = ga; }
}
function surety2D(a) {
  if (!suretyTopOn() || !pimg('sut/sut-body') || !pimg('sut/sut-shield') || !pimg('sut/sut-legs')) return false;
  const Q = suretyPose(a), drop = a.dropIn && a.emerge > 0, h = drop ? a.emerge / 0.55 * 220 : 0, rise = !drop && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1;
  const k = a.r / SU_U.r0 * SUTOP.K * (0.6 + 0.4 * rise) * (1 + h / 600), c = Math.cos(a.ang), s = Math.sin(a.ang), ga = ctx.globalAlpha, i = pl25Yaw(Q.sa, 32), kz = 1 + 0.004 * Math.max(0, Q.fz); // a lifted slab comes nearer
  for (const sh of [1, 0]) {
    const x = a.x + (sh ? h * 0.4 : 0), y = a.y + (sh ? h * 0.6 : -h); ctx.globalAlpha = ga * rise * (sh ? 0.9 * Math.max(0.25, 1 - h / 320) : 1); const fl = Math.min(0.75, (a.flash || 0) * 8);
    if (!sh && drop) { const go = ctx.globalCompositeOperation, g = ctx.createLinearGradient(0, y, 0, y - 80); g.addColorStop(0, 'rgba(255,120,60,.8)'); g.addColorStop(1, 'rgba(255,60,40,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - 8, y - 80, 16, 80); ctx.globalCompositeOperation = go; }
    suTop('sut-legs', Q.f * 16 + pl25Yaw(Q.L.a, 16), x + Q.jx * 0.4, y + Q.jy * 0.4, k, fl, sh);
    suTop('sut-body', suretyCell(SUTOP.at['sut-body'].meta, a), x + Q.jx + c * Q.b * k, y + Q.jy + s * Q.b * k, k, fl, sh);
    if (Q.sh >= 0) { const o = Q.fx * SUTOP.K, d = sh ? Q.fz * 0.5 : 0; suTop('sut-shield', Q.sh * 32 + i, x + Q.jx * 0.7 + c * o + d, y + Q.jy * 0.7 + s * o + d, k * kz, Math.min(0.8, (a.suFl || 0) * 7), sh); }
  }
  ctx.globalAlpha = ga; const y = a.y - h;
  if (a.suB && a.state === 4) { ctx.save(); ctx.translate(a.x, y); suretySwipe(a.ang, k, false, clamp(a.stT / SURETY.BAT_SWING, 0, 1)); ctx.restore(); }
  if (a.burn > 0 || a.slow > 0) { const go = ctx.globalCompositeOperation, w = a.r * 2; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + a.leg * 7) : 0.28; ctx.drawImage(lightSprite(a.burn > 0 ? '255,120,30' : '120,220,70'), a.x - w, y - w, w * 2, w * 2); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; }
  if (a.calling > 0) { bar(a.x, a.y - 56, 44, 1 - a.calling / a.callMax, '#ff5a48'); ctx.fillStyle = Math.sin(G.t * 16) > 0 ? '#ff5a48' : '#fff'; ctx.font = '700 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', a.x, a.y - 62); }
  if (a.stun > 0) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, y, a.r + 8, 0, TAU); ctx.stroke(); }
  if (a.hp < a.max) bar(a.x, y - 46, 44, a.hp / a.max, '#ff6b4a');
  return true;
}
function suretyWreck(d) { // top-down; the tilted wreck goes through ti25Wreck
  if (!suretyTopOn() || !pimg('sut/sut-dead')) return false; const age = G.t - d.t0, ga = ctx.globalAlpha, k = d.r / SU_U.r0 * SUTOP.K; ctx.globalAlpha = ga * clamp((20 - age) / 3, 0, 1);
  for (const sh of [1, 0]) suTop('sut-dead', pl25Yaw(d.rot + 0.25, 16), d.x, d.y, k, 0, sh); ctx.globalAlpha = ga;
  if (age < 9 && G.state === 'play' && Math.random() < 0.06) { const q = part(d.x + rand(-6, 6), d.y + rand(-6, 6), rand(-8, 8), rand(-20, -8), rand(1, 1.8), 4, 'rgba(50,48,46,.45)', 0.97, 14); q.kind = 3; }
  return true;
}

/* ---------- on the ground: dropped shields, and the strip a slam will hit ---------- */
function surety25Drop(q) { const P = PL25; pl25Begin(q.x, q.y, 0); P.a = clamp((20 - (G.t - q.t0)) / 3, 0, 1); P.ga = 0.3; pl25Cell('su-drop', pl25Yaw(q.rot, 8), 0, 0, 0, null, q.r / SU_U.r0); pl25End(); }
function suretyGround(vis) {
  for (const q of SURETY.drops) { if (!vis(q.x, q.y, 80)) continue;
    if (ti25On()) { if (pl25Ok('su-drop')) { PL25.shade = true; pl25Hook(surety25Drop, q); PL25.shade = false; pl25Hook(surety25Drop, q); } }
    else if (suretyTopOn() && pimg('sut/sut-drop')) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * clamp((20 - (G.t - q.t0)) / 3, 0, 1); for (const sh of [1, 0]) suTop('sut-drop', pl25Yaw(q.rot, 8), q.x, q.y, q.r / SU_U.r0 * SUTOP.K, 0, sh); ctx.globalAlpha = ga; } }
  if (!SPECIALS.surety.n) return;
  for (const a of G.aliens) {
    if (a.type !== 'surety' || a.hp <= 0 || a.state !== 1 && a.state !== 3 || !vis(a.x, a.y, 120)) continue;
    const bat = a.state === 3, f = clamp(1 - a.stT / (bat ? SURETY.BAT_WIND : SURETY.WIND), 0, 1), h = bat ? 24 : SURETY.HALF, x0 = 14, x1 = bat ? 88 : 100; // reach with the step it takes meanwhile
    ctx.save(); ctx.translate(a.x, a.y + (V25.on ? mc25Up(a.x, a.y, 0) : 0)); ctx.rotate(a.ang);
    ctx.fillStyle = 'rgba(255,60,35,.14)'; ctx.fillRect(x0, -h, x1 - x0, h * 2); ctx.fillStyle = 'rgba(255,70,40,.26)'; ctx.fillRect(x0, -h, (x1 - x0) * f, h * 2);
    ctx.strokeStyle = 'rgba(255,110,70,' + (0.55 + 0.35 * Math.sin(G.t * 26)) + ')'; ctx.lineWidth = 2; ctx.strokeRect(x0, -h, x1 - x0, h * 2); ctx.restore();
  }
}
function suretyLights(L, E, vis) {
  if (!SPECIALS.surety.n) return; const tilt = V25.on;
  for (const a of G.aliens) {
    if (a.type !== 'surety' || a.hp <= 0 || !vis(a.x, a.y, 100)) continue; const c = Math.cos(a.ang), s = Math.sin(a.ang), k = a.r / 18, up = (x, y, z) => y + (tilt ? mc25Up(x, y, z) : 0);
    L(a.x - c * 26, a.y - s * 26, 58, '255,130,50', tilt ? 0.4 : 0.22); if (!tilt) E(a.x - c * 25 * k, a.y - s * 25 * k, 9, '255,140,60', 0.5);
    if (!a.suB) { const st = suretyStage(a), x = a.x + c * 27 * k, y = a.y + s * 27 * k; L(x + c * 14, y + s * 14, 54, st === 2 ? '255,110,40' : '255,60,40', st === 2 ? 0.45 : a.state === 1 ? 0.5 : tilt ? 0.2 : 0.12); if (!tilt) for (const e of [-12, 0, 12]) E(x - s * e, y + c * e, st === 2 ? 9 : 6, st === 2 ? '255,120,50' : '255,70,45', 0.55); }
    else if (a.state === 3 || a.state === 4) { const x = a.x + c * 24 - s * 20, y = a.y + s * 24 + c * 20; L(x, y, 70, '255,130,60', 0.5); if (!tilt) E(x, y, 12, '255,150,80', 0.8); }
  }
}
function suretyMarks() { // screen space: a mark over its head while it winds up, for a slam seen past other machines
  if (!SPECIALS.surety.n) return;
  for (const a of G.aliens) if (a.type === 'surety' && a.hp > 0 && a.state === 1) { const x = w2sx(a.x), y = V25.on ? w2sy(a.y, v25Z(a) + SU_U.top + 14) : w2sy(a.y - 58); ctx.fillStyle = Math.sin(G.t * 30) > 0 ? '#ffd34a' : '#ff5a48'; ctx.font = '700 22px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText('!', x, y); ctx.fillText('!', x, y); }
}
