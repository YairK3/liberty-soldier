/* ===================== the show round a boss fight: entrance, phase changes, staggers, death, the health bar =====================
   Called by 04i-colossi and 04i-bosskit; mini-bosses (04o-*) call the same functions with their own state object, which needs
   name, col, hp, max, ghost, phase, phases, kind, x, y (plus top = height in 2.5D, intro: true for the full entrance and death, and
   show = { sub, ph, down, line } for its own words; see SHOW_TXT).
     bossShowWake(B)      entrance: letterbox, the camera goes to the boss, slow motion, title card. B.boss or B.intro only, once per
                          mission and boss. bossShowPhase / bossShowStagger / bossShowDown: see below. bossShowHit(B, kind): from coloHit.
     SHOW.k               'wake' or 'down' while a cinematic runs, else ''. Space, Enter, Esc, or A / B on a pad cut it short (bossShowSkip); keys
                          and clicks of the fight itself don't, or nobody holding W would ever see it.
   Time: the show runs on real time. bossShowTime(real, dt), called by frame() after hitstop, advances it and returns the slowed step.
   When something steps the game without frame() (tests, the bot), updateBossShow drives the same clock from the simulation, so a show
   always ends. SHOW.owe tells the two apart: simulation time that frame() has already accounted for.
   Camera: bossCamOff / bossCamOn sit round camFollow (11-main). The follow camera (or the 2.5D director) keeps running underneath and is
   put back before every step; the shot is blended on top by SHOW.e, and the zoom by SHOW.mul, which updateZoom multiplies in. So nothing
   can stay stuck: with no show SHOW.mul is 1 and G.cam is the follow camera's own.
   The soldier can't be hurt during a cinematic and for SHOW_K.grace after it (bossShowSafe, asked by hurtPlayer).
   Accessibility: SAVE.acc.stop off = no slow motion, flash scales the white-out, kick the shove, shake as everywhere. prefers-reduced-motion or kick at 0
   (showCalm): the camera stays on the soldier; letterbox and cards only fade. */
const SHOW_TXT = {
  worm: { sub: 'The First Voice', ph: ['The Hunt', 'Full Voice', 'Fury'], line: {
    2: 'Varga: "It is singing at full strength. When the ring comes, dive through it."',
    3: 'Varga: "It is hurt and it is furious. When it stands up tall, get out from under it."' } },
  foundry: { sub: 'The Last Collector', ph: ['Assessment', 'Penalty', 'Foreclosure'], line: {
    2: 'Oath Actual: "It has shells in those chimneys. Keep moving and they land behind you."',
    3: 'Oath Actual: "The furnace is running away. Its core is open from the sides now."' } },
  fermata: { sub: 'The Held Note', ph: [], line: {} },
};
const SHOW_NUM = ['', 'I', 'II', 'III', 'IV'];
const SHOW_K = { wake: 3.5, card: 1.15, inn: 0.6, out: 0.55, noSkip: 0.6, grace: 1, max: 9, slow: 0.3, blow: 0.13, bar: 0.11 };
const SHOW = {
  w: null, k: '', B: null, t: 0, T: 0, wt: 0, cam: false, noCam: false, skip: false, e: 0, e0: 0, mul: 1, owe: 0, rdt: 0, safeT: 0, slowT: 0, slowD: 1, slowK: 1,
  base: { x: 0, y: 0, z: 0 }, pose: { x: 0, v: 0, s: 0, on: false }, box: { x0: 0, x1: 0, v0: 0, v1: 0 }, seen: {}, rings: [], ban: null, card: null, staged: null, stagedT: 0, rag: 0,
  bar: { B: null, tr: 1, hold: 0, last: 1, arm: 0, weak: 0, hit: 0, fill: 1, fade: 0, t: 0, leg: [] }, barOn: 0, cine: false, y0: 58, msgY: 0, rectT: -1, wpnR: 0, barW: 0, mg: '', pads: null // pads: buttons already held when it began don't skip it
};
const SHOW_NONE = { sub: '', ph: [], line: {} };
function showTxt(B) { return B.show || SHOW_TXT[B.kind] || SHOW_NONE; }
function showPh(B, n) { const L = showTxt(B).ph; return (L && L[n - 1]) || ''; }
const showMQ = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
function showCalm() { return !SAVE.acc.kick || !!(showMQ && showMQ.matches); }
function showName(B) { return (B.d && B.d.name) || B.name || 'Giant'; }
function showCol(B) { return (B.d && B.d.col) || B.col || '#ff8a3a'; }
function showBig(B) { return !!(B.boss || B.intro); }
function bossShowCine() { return SHOW.k !== '' && SHOW.w === G.world && !G.player.dead && !(SHOW.skip && SHOW.e < 0.5); } // the picture belongs to the show: no crosshair, no markers
function bossShowSafe() { return SHOW.w === G.world && (SHOW.k !== '' || SHOW.safeT > 0); }
function showReset() { // a new mission, or back on the ship: nothing carries over
  bossCamOff(); const S = SHOW, b = S.bar;
  S.w = G.world; S.k = ''; S.B = S.ban = S.card = S.staged = null; S.t = S.e = S.owe = S.rdt = S.safeT = S.slowT = 0; S.seen = {}; S.rings.length = 0; S.skip = false; S.pose.on = false;
  b.B = null;
}

/* ---------- what the fight calls ---------- */
function bossShowWake(B) {
  if (SHOW.w !== G.world) showReset();
  const p = G.player, id = B.kind || showName(B); B.t0 = G.time || 0;
  if (!showBig(B) || SHOW.seen[id] || G.state !== 'play' || G.result || G.tut || G.range) return;
  SHOW.seen[id] = true; showBegin('wake', B, SHOW_K.wake);
  if (p.dead || p.dropT > 0) { SHOW.k = ''; SHOW.card = null; showBanner(B, '', showName(B), showTxt(B).sub || B.epithet); return; } // on his way down: no camera to take
  SHOW.card = { at: SHOW_K.card, a: showName(B).toUpperCase(), b: '', sub: (showTxt(B).sub || B.epithet || '').toUpperCase(), foot: '', col: showCol(B) };
  if (B.kind === 'worm' && B.parts) SHOW.staged = B; // it comes up to show itself: updateBossShow
}
function bossShowPhase(B, n) {
  if (SHOW.w !== G.world) showReset();
  const T = showTxt(B), at = showAt(B), kick = SAVE.acc.kick, p = G.player, d = Math.hypot(at.x - p.x, at.y - p.y) || 1;
  showBanner(B, SHOW_NUM[n] || '', showPh(B, n) || 'Phase ' + n, showName(B));
  showRing(at, 760, 0.9, showCol(B)); showRing(at, 460, 0.7, '#fff2d8');
  coloDirt(at.x, at.y, 16, 260); addLight(at.x, at.y, 420, showRgb(showCol(B)), 0.5, 0.9);
  if (!SHOW.k) { SHOW.slowT = SHOW.slowD = 0.75; SHOW.slowK = 0.25; SHOW.owe = Math.max(SHOW.owe, STEP * 3); }
  G.shake = Math.max(G.shake, 16); G.kick.x = clamp(G.kick.x + (p.x - at.x) / d * 12 * kick, -14, 14); G.kick.y = clamp(G.kick.y + (p.y - at.y) / d * 12 * kick, -14, 14); // the roar shoves the camera
  if (V25.on) dirBlast(at.x, at.y, 200);
  AU.play('roar', 0, at.x, at.y); AU.play(B.kind === 'foundry' || (B.d && B.d.mach) ? 'dropalarm' : 'heavygrowl', 0, at.x, at.y); AU.play('bigboom', 0, at.x, at.y); AU.muffle(0.7);
  if (T.line && T.line[n]) storyLine(T.line[n]);
}
function bossShowStagger(B, sec, why) { // the bar itself cracks open (bossBar): that is the message
  if (SHOW.w !== G.world) showReset();
  const at = showAt(B); B.stagTxt = (why || '').toUpperCase(); B.stagMax = sec || B.stag || 1; B.stagEnd = G.t + B.stagMax;
  showRing(at, 420, 0.6, '#ffd75a'); G.shake = Math.max(G.shake, 10); addLight(at.x, at.y, 360, '255,215,110', 0.5, 0.9);
  if (!SHOW.k) { SHOW.slowT = SHOW.slowD = 0.35; SHOW.slowK = 0.35; SHOW.owe = Math.max(SHOW.owe, STEP * 3); }
  AU.play('shieldbreak', 0, at.x, at.y); AU.play('fracture', 0, at.x, at.y); AU.play('stagger', 0, at.x, at.y); AU.play('sting');
}
function stagLeft(B) { return B.dead ? 0 : B.stag != null ? Math.max(0, B.stag) : Math.max(0, (B.stagEnd || 0) - G.t); } // a mini-boss that keeps no count of its own still gets its timer
function bossShowDown(B) {
  if (SHOW.w !== G.world) showReset();
  const p = G.player, T = showTxt(B), sec = Math.max(1, Math.round((G.time || 0) - (B.t0 || 0))), at = showAt(B); let foot = '';
  if (B.t0 != null && !G.tut && !G.range) { // the fastest kill per boss and difficulty, kept in the save
    const id = (B.kind || '').replace(/[^a-z]/g, '').slice(0, 16) + clamp(G.diffIdx | 0, 0, 3), was = (SAVE.bossBest || (SAVE.bossBest = {}))[id];
    foot = 'TIME ' + fmtTime(sec) + (was && was <= sec ? '   ·   BEST ' + fmtTime(was) : was ? '   ·   NEW BEST' : ''); if (!was || sec < was) SAVE.bossBest[id] = sec;
  }
  showRing(at, 900, 1, showCol(B)); SHOW.slowT = 0; SHOW.staged = null;
  if (!showBig(B) || G.state !== 'play' || G.result || p.dead || p.dropT > 0) { showBanner(B, '', showName(B) + ' ' + (T.down || 'down').toLowerCase(), foot); return; }
  showBegin('down', B, SHOW_K.max); SHOW.card = { at: 99, a: showName(B).toUpperCase(), b: (T.down || 'down').toUpperCase(), sub: '', foot, col: showCol(B) };
}
function bossShowHit(B, kind) { // how the last hit went, for the bar: 'bounce' | 'half' | 'hit' | 'crit'
  const b = SHOW.bar; if (b.B !== B) return;
  b.hit = 1; if (kind === 'bounce') { if (b.weak < 0.5) b.arm = 1; } else if (kind === 'crit') { b.weak = 1; b.arm = 0; }
}

/* ---------- the clock ---------- */
function showBegin(k, B, T) {
  const S = SHOW; S.e0 = S.k ? S.e : 0; S.k = k; S.B = B; S.t = 0; S.T = T; S.wt = 0; S.skip = false; S.noCam = showCalm(); S.slowT = 0; S.owe = Math.max(S.owe, STEP * 3); S.rag = G.player.ragT; S.pads = new Set(BIND.down.keys());
  if (!S.e0) S.pose.on = false;
  if (CM.open && !CM.ready) closeMenu();
}
function bossShowSkip() { // the camera goes home at once; returns false when there was nothing to skip
  const S = SHOW; if (!S.k || S.skip || S.t < SHOW_K.noSkip) return false;
  S.skip = true; S.e0 = 0; S.T = Math.min(S.T, S.t + SHOW_K.out); return true;
}
function showScale() { // how fast the game runs now
  const S = SHOW; if (!SAVE.acc.stop) return 1;
  let s = 1;
  if (S.k === 'wake') { const at = S.card ? S.card.at : 1; s = S.B.kind === 'worm' ? lerp(1, SHOW_K.slow, clamp((S.t - at - 0.1) / 0.4, 0, 1)) : lerp(0.7, SHOW_K.slow, clamp(S.t / 1.4, 0, 1)); s = lerp(1, s, clamp((S.T - S.t) / SHOW_K.out, 0, 1)); }
  else if (S.k === 'down') s = S.t < 0.75 ? SHOW_K.blow : S.wt && !S.skip ? lerp(0.75, 1, clamp(1 - (S.T - S.t) / SHOW_K.out, 0, 1)) : lerp(SHOW_K.blow, 0.95, clamp((S.t - 0.75) / 0.5, 0, 1));
  else if (S.slowT > 0) s = lerp(1, S.slowK, clamp(S.slowT / S.slowD * 1.6, 0, 1));
  return s;
}
function showBusy() { const S = SHOW; return S.k !== '' || S.slowT > 0 || S.safeT > 0 || !!S.ban || S.rings.length > 0; }
function bossShowTime(real, dt) { // from frame(): real = the frame's length, dt = after hitstop; returns the simulation time to add
  if (SHOW.w !== G.world || (G.state !== 'play' && G.state !== 'pause' && showBusy())) showReset();
  if (dt <= 0 || G.state !== 'play' || !showBusy()) return dt;
  showTick(real); dt = Math.min(dt, real * showScale()); SHOW.owe += dt; return dt;
}
function updateBossShow(dt) { // every simulation step
  const S = SHOW, p = G.player; if (S.w !== G.world) showReset();
  if (showBusy()) { if (S.owe > dt * 0.5) S.owe -= dt; else showTick(dt / Math.max(0.1, showScale())); } else S.owe = 0;
  if (bossShowSafe()) { if (p.ragT > S.rag && !(p.z > 0)) { p.ragT = p.rvx = p.rvy = 0; } S.rag = p.ragT; } // nothing flings him about meanwhile either
  const B = S.staged; if (!B) return;
  if (S.k === 'wake' && S.B === B && B.state === 'hunt') { // the Diapason comes up, all of it, to be looked at
    const dx = p.x - B.x, dy = p.y - B.y, d = Math.hypot(dx, dy) || 1; B.ex = B.x; B.ey = B.y; B.ux = dx / d; B.uy = dy / d; B.ang = Math.atan2(dy, dx); B.mode = 'rear'; B.state = 'tell'; B.tellMax = B.stT = 0.5; S.stagedT = B.t;
  } else if (B.state === 'rear' && !B.atk) { B.spit = 1; if (S.k !== 'wake') { B.hold = Math.min(B.hold, 0.15); if (B.t - S.stagedT > 12) { B.state = 'recover'; B.stT = 1; } } } // it doesn't attack yet, and goes under as soon as you have the controls back
  else if (B.state !== 'tell' && B.state !== 'rear') S.staged = null;
}
function showTick(dt) { // real seconds
  const S = SHOW, p = G.player; S.rdt += dt; S.safeT = Math.max(0, S.safeT - dt); S.slowT = Math.max(0, S.slowT - dt);
  if (S.ban && (S.ban.t += dt) > S.ban.T) S.ban = null;
  for (let i = S.rings.length - 1; i >= 0; i--) if ((S.rings[i].t += dt) > S.rings[i].T) S.rings.splice(i, 1);
  if (!S.k) return;
  G.flash = Math.max(0, Math.min(G.flash || 0, 0.25) - dt * 2.2); // the blasts' own flash would hang in the air at this speed
  const t0 = S.t, B = S.B; S.t += dt;
  if ((p.dead || G.result) && !S.skip) { S.skip = true; S.e0 = 0; S.T = Math.min(S.T, S.t + SHOW_K.out); } // the soldier died all the same, or the mission is decided
  for (const k of SHOW_PADS) if (BIND.down.has(k) && !S.pads.has(k)) bossShowSkip(); // pressed since it began
  if (S.k === 'wake' && S.card && t0 < S.card.at && S.t >= S.card.at && !S.skip) { const at = showAt(B); AU.play('bigboom', 0, at.x, at.y); AU.play(B.kind === 'foundry' ? 'mstep' : 'roar', 1, at.x, at.y); G.shake = Math.max(G.shake, 9); }
  if (S.k === 'down' && !S.wt && !S.skip && (S.t > 3.6 || (S.t > 1.5 && (B.deadT == null || B.deadT >= (B.kind === 'foundry' && V25.on ? 2.2 : 1.55))))) { // the last blast: white, then quiet
    const at = showAt(B); S.wt = S.t; S.card.at = S.t + 0.45; S.T = S.t + 3.5; blastFx(at.x, at.y, 150); showRing(at, 1000, 1.1, '#fff2d8'); G.shake = Math.max(G.shake, 22); AU.play('bigboom', 0, at.x, at.y); AU.play('heavy', 0, at.x, at.y); AU.muffle(3);
  }
  if (S.k === 'down' && S.card && t0 < S.card.at && S.t >= S.card.at && !S.skip) AU.play('sting');
  const inn = showEase(S.t / SHOW_K.inn), out = showEase((S.T - S.t) / SHOW_K.out); S.e = S.noCam ? 0 : Math.min(Math.max(S.e0, inn), out);
  if (S.t >= S.T || S.t > SHOW_K.max) { if (S.k === 'wake') { S.bar.fill = 0; } S.k = ''; S.card = null; S.e = 0; S.safeT = SHOW_K.grace; S.skip = false; }
}
function showEase(f) { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }
const SHOW_KEYS = ['Space', 'Enter', 'NumpadEnter', 'Escape'], SHOW_PADS = ['pad0', 'pad1'];
addEventListener('keydown', e => { if (SHOW.k && G.state === 'play' && !e.repeat && SHOW_KEYS.includes(e.code) && bossShowSkip()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // the press does nothing else: no menu, no pause

/* ---------- the camera ---------- */
function showBaseScale() { return BASE_SCALE * (G.zoom || 1) * (V25.on ? DIR.punch : 1); }
function bossCamOff() { if (!SHOW.cam) return; const c = G.cam, b = SHOW.base; c.x = b.x; c.y = b.y; c.z = b.z; SHOW.cam = false; SHOW.mul = 1; SCALE = showBaseScale(); }
function bossCamOn() {
  const S = SHOW, c = G.cam, b = S.base, P = S.pose, dt = S.rdt; S.rdt = 0;
  if (!S.k || S.w !== G.world || S.noCam || S.e <= 0) { P.on = false; return; }
  const B = S.B, q = showBox(B), W = q.x1 - q.x0, H = q.v1 - q.v0, s0 = showBaseScale();
  const s = clamp(Math.min(VW * 0.8 / W, VH * 0.6 / H), s0 * (V25.on ? 0.3 : 0.6), s0 * (V25.on ? 1.2 : 1.45)), x = (q.x0 + q.x1) / 2, v = (q.v0 + q.v1) / 2 + VH * 0.075 / s, k = P.on ? 1 - Math.exp(-dt * 5) : 1; // a little above the middle: the title goes below
  P.x = lerp(P.on ? P.x : x, x, k); P.v = lerp(P.on ? P.v : v, v, k); P.s = lerp(P.on ? P.s : Math.log(s), Math.log(s), k); P.on = true;
  b.x = c.x; b.y = c.y; b.z = c.z || 0; S.cam = true; S.mul = Math.exp((P.s - Math.log(s0)) * S.e) * (S.k === 'wake' ? 1 + 0.05 * clamp(S.t / SHOW_K.wake, 0, 1) * S.e : 1); SCALE = s0 * S.mul; // and it creeps closer
  c.x = lerp(b.x, P.x, S.e); const V = lerp(b.y * V25.KY - b.z * V25.KZ, P.v, S.e);
  if (V25.on) { c.y = lerp(b.y, B.y, S.e); c.z = (c.y * V25.KY - V) / V25.KZ; } else c.y = V;
}
/* the boss in the picture's own plane (x across, v down), world units: what the shot has to hold */
function showBox(B) {
  const q = SHOW.box, p = G.player;
  if (V25.on && B.parts) { const f = dirBossBox(B), b = DIR.box; if (f < 1 && b.x1 > b.x0) { const pv = p.y * V25.KY - groundZ(p.x, p.y) * V25.KZ; q.x0 = b.x0 + p.x - 90; q.x1 = b.x1 + p.x + 90; q.v0 = b.v0 + pv; q.v1 = b.v1 + pv + 40; return q; } } // the director knows how tall it stands (09b)
  const at = showAt(B), rx = B.kind === 'worm' ? 210 : B.parts ? 190 : 130, up = B.kind === 'worm' ? 210 : B.parts ? 150 : 110, v = at.y * V25.KY - groundZ(at.x, at.y) * V25.KZ;
  q.x0 = at.x - rx; q.x1 = at.x + rx; q.v0 = v - up - (V25.on ? (B.top || 300) * V25.KZ : 0); q.v1 = v + 110; return q;
}
const SHOW_AT = { x: 0, y: 0 };
function showAt(B) { // where it stands: the worm's middle while it is out of the ground, else the boss itself
  const o = SHOW_AT; o.x = B.x; o.y = B.y; if (B.kind !== 'worm' || !B.parts) return o;
  if (B.dead ? B.head.s > 0 : coloSurfaced(B) || B.state === 'tell') { o.x = B.ex; o.y = B.ey; if (B.state === 'arc' || B.state === 'down' || B.dead) { let n = 0, x = 0, y = 0; for (const a of B.parts) if (B.dead ? a.s > 0 : !a.under) { n++; x += a.gx; y += a.gy; } if (n) { o.x = x / n; o.y = y / n; } } }
  return o;
}

/* ---------- drawing ---------- */
const SHOW_RGB = {};
function showRgb(c) { return SHOW_RGB[c] || (SHOW_RGB[c] = '' + hexRgb(c)); }
function showRing(at, R, T, col) { if (SHOW.rings.length < 8) SHOW.rings.push({ x: at.x, y: at.y, z: groundZ(at.x, at.y), R, T, t: 0, col: showRgb(col) }); }
function showBanner(B, num, txt, sub) { SHOW.ban = { t: 0, T: 2.5, num, txt: txt.toUpperCase(), sub: (sub || '').toUpperCase(), col: showCol(B) }; }
/* spaced capitals, letter by letter (canvas letterSpacing isn't in GLX). f = how far the word has come in, 0..1. Returns its width */
const SHOW_W = {};
function showWidth(txt, font, tr) { const key = font + tr + txt; let w = SHOW_W[key]; if (w == null || SHOW_W.fonts !== document.fonts.status) { if (SHOW_W.fonts !== document.fonts.status) { for (const k in SHOW_W) delete SHOW_W[k]; SHOW_W.fonts = document.fonts.status; } ctx.font = font; w = -tr; for (const c of txt) w += ctx.measureText(c).width + tr; SHOW_W[key] = w; } return w; }
function showWord(txt, x, y, font, tr, col, f, al) {
  const g = ctx, w = showWidth(txt, font, tr), n = txt.length; g.font = font; g.textAlign = 'left'; g.fillStyle = col;
  for (let i = 0; i < n; i++) { const c = txt[i], e = f >= 1 ? 1 : showEase(f * (1 + n * 0.12) - i * 0.12); if (e > 0 && c !== ' ') { g.globalAlpha = al * e; g.fillText(c, x, y + (1 - e) * 10); } x += g.measureText(c).width + tr; }
  g.globalAlpha = 1; return w;
}
const showFont = (px, w) => (w || 700) + ' ' + Math.round(px) + 'px Rajdhani, "Barlow Condensed", sans-serif';
function showPlate(cx, y0, h, w, a, up, dn) { // a soft dark band behind words; up, dn = the part of its height that fades out above and below
  const g = ctx, gr = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); gr.addColorStop(0, 'rgba(6,8,12,0)'); gr.addColorStop(0.25, 'rgba(6,8,12,' + a + ')'); gr.addColorStop(0.75, 'rgba(6,8,12,' + a + ')'); gr.addColorStop(1, 'rgba(6,8,12,0)');
  const A = g.globalAlpha, N = 7, top = Math.round(y0), bot = Math.round(y0 + h), et = Math.round(h * up), eb = Math.round(h * dn); g.fillStyle = gr; g.fillRect(cx - w / 2, top + et, w, bot - top - et - eb);
  for (let i = 0; i < N; i++) { g.globalAlpha = A * showEase((i + 0.5) / N); let a0 = Math.round(et * i / N), a1 = Math.round(et * (i + 1) / N); if (a1 > a0) g.fillRect(cx - w / 2, top + a0, w, a1 - a0); a0 = Math.round(eb * i / N); a1 = Math.round(eb * (i + 1) / N); if (a1 > a0) g.fillRect(cx - w / 2, bot - a1, w, a1 - a0); }
  g.globalAlpha = A;
}
function showLine(cx, y, half, f, col, al) { // a thin line that draws itself outward from a small diamond
  const g = ctx, L = half * showEase(f); if (L < 1) return; const gr = g.createLinearGradient(cx - L, 0, cx + L, 0), c = showRgb(col); gr.addColorStop(0, 'rgba(' + c + ',0)'); gr.addColorStop(0.2, 'rgba(' + c + ',1)'); gr.addColorStop(0.8, 'rgba(' + c + ',1)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
  g.globalAlpha = al; g.fillStyle = gr; g.fillRect(cx - L, y, L * 2, 1.5); g.fillStyle = col; const r = 4 * clamp(f * 3, 0, 1); g.beginPath(); g.moveTo(cx, y + 0.75 - r); g.lineTo(cx + r, y + 0.75); g.lineTo(cx, y + 0.75 + r); g.lineTo(cx - r, y + 0.75); g.closePath(); g.fill(); g.globalAlpha = 1;
}
function drawBossShow() { // last thing draw() does
  const S = SHOW, on = S.w === G.world && (G.state === 'play' || G.state === 'pause');
  const cine = on && bossShowCine(); if (cine !== S.cine) { S.cine = cine; $('hud').classList.toggle('cine', cine); }
  showMsgRoom(on);
  if (!on || !showBusy()) return;
  const g = ctx; g.save(); drawShowRings();
  if (S.k === 'down' && S.wt && !S.skip) { const f = S.t - S.wt, a = Math.min(f / 0.07, clamp(1 - (f - 0.22) / 1.1, 0, 1)) * 0.85 * SAVE.acc.flash; if (a > 0) { g.fillStyle = 'rgba(255,248,236,' + a.toFixed(3) + ')'; g.fillRect(0, 0, VW, VH); } }
  if (S.k && !G.player.dead) {
    const e = S.skip ? S.e : Math.max(S.e, showEase(S.t / 0.35) * showEase((S.T - S.t) / 0.4)), h = VH * SHOW_K.bar * e;
    g.fillStyle = '#000'; g.fillRect(0, 0, VW, h); g.fillRect(0, VH - h, VW, h + 1);
    if (S.card) drawShowCard(S.card, S.t - S.card.at, S.skip ? S.e : clamp((S.T - S.t) / 0.45, 0, 1));
    if (!S.skip && S.t > 0.9) { g.globalAlpha = 0.8 * clamp((S.t - 0.9) * 2, 0, 1) * clamp((S.T - S.t) * 2, 0, 1); g.font = '600 16px "Barlow Condensed", sans-serif'; g.textAlign = 'right'; g.fillStyle = '#c8d0da'; g.fillText(BIND.pad ? 'A  skip' : 'SPACE  skip', VW - 24, VH - h / 2 + 4); g.globalAlpha = 1; }
  }
  if (S.ban && !S.k && !G.player.dead) drawShowBanner(S.ban);
  g.restore();
}
function drawShowCard(c, t, al) {
  if (t <= 0 || al <= 0) return;
  const down = !!c.b, sz0 = clamp(VW * (down ? 0.062 : 0.078), 30, VH * 0.155), full = down ? c.a + ' ' + c.b : c.a; let sz = sz0, tr = sz * 0.16;
  { const w = showWidth(full, showFont(sz), tr); if (w > VW * 0.88) { sz *= VW * 0.88 / w; tr = sz * 0.16; } }
  const font = showFont(sz), w = showWidth(full, font, tr), cx = VW / 2, y = down ? VH * 0.76 : VH * (1 - SHOW_K.bar) - sz * 0.62, x = cx - w / 2;
  { const y0 = y - sz * 1.25, y1 = down ? y + sz * 1.05 : VH * (1 - SHOW_K.bar); showPlate(cx, y0, y1 - y0, Math.max(w * 1.8, VW * 0.5), 0.72 * al * clamp(t * 3, 0, 1), 0.35, down ? 0.25 : 0); } // the entrance's runs into the letterbox
  const f = clamp(t / 0.55, 0, 1);
  showWord(c.a, x, y, font, tr, '#f6f1e6', f, al);
  if (down) showWord(c.b, x + showWidth(c.a + ' ', font, tr) + tr, y, font, tr, c.col, clamp((t - 0.45) / 0.5, 0, 1), al);
  showLine(cx, y + sz * 0.2, Math.min(w * 0.62, VW * 0.42), clamp((t - 0.15) / 0.6, 0, 1), c.col, al);
  const s2 = Math.max(13, sz * 0.24), foot = c.sub || c.foot; if (foot) { const fn = showFont(s2, 600), tw = s2 * (c.sub ? 0.42 : 0.16); showWord(foot, cx - showWidth(foot, fn, tw) / 2, y + sz * 0.2 + s2 * 1.45, fn, tw, c.sub ? c.col : '#d6dde6', clamp((t - (down ? 0.9 : 0.4)) / 0.5, 0, 1), al); }
}
function drawShowBanner(b) { // a phase's name: short, clear of the middle of the screen
  const g = ctx, al = Math.min(clamp(b.t / 0.12, 0, 1), clamp((b.T - b.t) / 0.4, 0, 1)), sz = clamp(VH * 0.072, 26, 62), y = VH * 0.86;
  const font = showFont(sz), tr = sz * 0.14, w = showWidth(b.txt, font, tr), nw = b.num ? showWidth(b.num, font, 1) + sz * 0.75 : 0, cx = Math.min(Math.max(VW / 2, SHOW.wpnR + 18 + (w + nw) / 2), Math.max(VW / 2, VW - 10 - (w + nw) / 2)), x = cx - (w + nw) / 2, pop = 1 + 0.35 * Math.exp(-b.t * 16);
  showPlate(cx, y - sz * 1.05, sz * 2, Math.max((w + nw) * 1.8, 460), 0.7 * al, 0.2, 0.25);
  g.save(); g.translate(cx, y - sz * 0.3); g.scale(pop, pop); g.translate(-cx, -(y - sz * 0.3));
  if (b.num) { g.globalAlpha = al; g.fillStyle = b.col; const bw = nw - sz * 0.3; g.fillRect(x - sz * 0.1, y - sz * 0.74, bw, sz * 0.88); showWord(b.num, x - sz * 0.1 + (bw - showWidth(b.num, font, 1)) / 2, y, font, 1, '#14100c', 1, al); }
  showWord(b.txt, x + nw, y, font, tr, '#f6f1e6', 1, al); g.restore();
  showLine(cx, y + sz * 0.27, Math.max((w + nw) * 0.65, 160), clamp(b.t / 0.4, 0, 1), b.col, al);
  if (b.sub) { const s2 = Math.max(12, sz * 0.27), fn = showFont(s2, 600), t2 = s2 * 0.3; showWord(b.sub, cx - showWidth(b.sub, fn, t2) / 2, y + sz * 0.27 + s2 * 1.35, fn, t2, '#c3cbd6', 1, al); }
}
function drawShowRings() { // shock rings running out over the ground
  const g = ctx; g.globalCompositeOperation = 'lighter';
  for (const r of SHOW.rings) {
    const f = r.t / r.T, R = r.R * (1 - (1 - f) ** 3) * SCALE, a = (1 - f) ** 1.5; if (R < 4 || a <= 0.01) continue;
    const x = w2sx(r.x), y = w2sy(r.y, r.z), w = 1 - Math.min(0.5, 90 * SCALE / R); if (x < -R || y < -R || x > VW + R || y > VH + R) continue;
    g.save(); g.translate(x, y); g.scale(1, V25.KY); const gr = g.createRadialGradient(0, 0, R * w, 0, 0, R);
    gr.addColorStop(0, 'rgba(' + r.col + ',0)'); gr.addColorStop(0.7, 'rgba(' + r.col + ',' + (0.4 * a).toFixed(3) + ')'); gr.addColorStop(0.93, 'rgba(255,244,222,' + (0.75 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,244,222,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.restore();
  }
  g.globalCompositeOperation = 'source-over';
}

/* the camera of both views: 09c-camfeel follows the soldier, and a boss's entrance and death borrow the picture */
function camFollow(dt) { bossCamOff(); camFollowSoldier(dt); bossCamOn(); }

/* ---------- the health bar, under the compass ---------- */
function bossBarOf() { // whose bar shows: an awake colossus within 1600 (coloEngaged), else the mission's mini-boss
  const B = coloEngaged(); if (B) return B; const m = G.miniBoss, p = G.player;
  return m && !m.dead && m.hp > 0 && m.max > 0 && m.awake !== false && d2(m.x, m.y, p.x, p.y) < 1600 * 1600 ? m : null;
}
function showMsgRoom(on) { // the bar hangs under the compass, and the messages start under the bar, whatever the HUD's size
  const S = SHOW, m = $('msg'), has = on && S.barOn > 0; if (S.barOn > 0) S.barOn--;
  if (S.rectT < 0 || Math.abs(G.t - S.rectT) > 0.5) { S.rectT = G.t; const c = $('compass').getBoundingClientRect(); S.y0 = c.height > 0 ? Math.round(c.bottom) + 4 : 12; const r = m.getBoundingClientRect(); const q = $('wpn').getBoundingClientRect(); S.wpnR = q.width ? q.right : 0; S.msgY = r.top - (parseFloat(m.style.marginTop) || 0); }
  const mg = has ? Math.max(0, S.y0 + 50 - S.msgY) + 'px' : ''; if (mg !== S.mg) { S.mg = mg; m.style.marginTop = mg; }
}
function bossBar() {
  const B = bossBarOf(), S = SHOW, b = S.bar, g = ctx; bossHud(!!B); if (!B) { b.B = null; return; }
  S.barOn = 3; const f = clamp(B.hp / B.max, 0, 1), dt = b.B === B ? clamp(G.t - b.t, 0, 0.05) : 0; b.t = G.t;
  if (b.B !== B) { b.B = B; b.tr = b.last = f; b.arm = b.weak = b.hit = b.hold = 0; b.fade = 0; b.leg.length = 0; if (!S.seen[B.kind] || B.hp < B.max) b.fill = 1; }
  if (f < b.last - 0.0004) b.hold = 0.5; b.last = f; b.hold -= dt; if (b.hold <= 0) b.tr = Math.max(f, b.tr - 0.4 * dt); if (b.tr < f) b.tr = f; // the chunk just lost hangs on, then drains
  b.arm = Math.max(0, b.arm - dt * 2); b.weak = Math.max(0, b.weak - dt * 3.2); b.hit = Math.max(0, b.hit - dt * 9); b.fill = Math.min(1, b.fill + dt / 0.9); b.fade = Math.min(1, b.fade + dt * 5);
  const small = VH < 560, W = Math.round(clamp(VW * 0.4, 230, 540)), H = small ? 7 : 9, x0 = Math.round(VW / 2 - W / 2), y0 = S.y0, col = showCol(B), rgb = showRgb(col), al = b.fade;
  S.barW = W; const cuts = B.phases || BOSS_PH[B.kind] || [], n = cuts.length + 1, ph = B.phase || 1, sl = stagLeft(B), st = sl > 0 ? clamp(Math.min(sl / 0.2, ((B.stagMax || sl + 1) - sl) / 0.12), 0, 1) : 0, roar = B.phaseT > 0;
  g.save(); g.globalAlpha = al; showPlate(VW / 2, y0 - 2, 50, W * 2.05, 0.8 * al, 0.08, 0.3); g.globalAlpha = al;
  // name on the left; the phase it is in and a pip for each on the right
  const ty = y0 + 13; g.textAlign = 'left'; showWord(showName(B).toUpperCase(), x0, ty, showFont(small ? 14 : 17), small ? 1.6 : 2.4, '#f4efe4', 1, al);
  g.globalAlpha = al; let px = x0 + W - 5;
  if (n > 1) { for (let i = n; i >= 1; i--) { g.beginPath(); const r = i === ph ? 5 : 3.6; g.moveTo(px, ty - 5 - r); g.lineTo(px + r, ty - 5); g.lineTo(px, ty - 5 + r); g.lineTo(px - r, ty - 5); g.closePath(); g.fillStyle = i === ph ? col : i < ph ? 'rgba(255,255,255,.16)' : 'rgba(' + rgb + ',.45)'; g.fill(); px -= 13; } }
  if (showPh(B, ph) && !small) { g.textAlign = 'right'; g.font = '600 13px "Barlow Condensed", sans-serif'; g.fillStyle = '#e6dccd'; g.fillText(showPh(B, ph).toUpperCase(), px + 2, ty - 0.5); }
  // the bar, a piece for each phase; a stagger cracks it open along its length
  const by = y0 + 19, open = 7 * st, fill = b.fill * b.fill * (3 - 2 * b.fill), sf = Math.min(f, fill), tr = Math.min(b.tr, fill); let hi = 1;
  for (let i = 0; i < n; i++) {
    const lo = i < cuts.length ? cuts[i] : 0, a0 = x0 + W * lo + (lo > 0 ? 1.5 : 0), a1 = x0 + W * hi - (hi < 1 ? 1.5 : 0), at = v => clamp(x0 + W * v, a0, a1); hi = lo;
    for (let k = 0; k < (st > 0 ? 2 : 1); k++) {
      const h = st > 0 ? H / 2 : H, y = by + (st > 0 ? (k ? H / 2 + open * 2 : 0) : 0); g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(a0 - 1, y - 1, a1 - a0 + 2, h + 2); g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(a0, y, a1 - a0, h);
      if (at(tr) > at(sf)) { g.fillStyle = '#ffe9c2'; g.fillRect(at(sf), y, at(tr) - at(sf), h); }
      const fw = at(sf) - a0; if (fw <= 0) continue;
      const gr = g.createLinearGradient(0, by, 0, by + H + open * 2); gr.addColorStop(0, '#fff0d8'); gr.addColorStop(0.22, col); gr.addColorStop(1, 'rgba(' + rgb + ',.72)'); g.fillStyle = gr; g.fillRect(a0, y, fw, h);
      const steel = Math.max(b.arm, roar ? 0.85 : 0); if (steel > 0.02) { // armoured: the colour goes out of it and a glint runs along
        g.fillStyle = 'rgba(134,146,160,' + (0.85 * Math.min(1, steel * 1.6)).toFixed(3) + ')'; g.fillRect(a0, y, fw, h); const gx = x0 + W * ((G.t * 1.1) % 1.3) - 40, l = Math.max(a0, gx), r = Math.min(a0 + fw, gx + 40); if (r > l) { g.fillStyle = 'rgba(255,255,255,' + (0.6 * Math.min(1, steel * 1.6)).toFixed(3) + ')'; g.fillRect(l, y, r - l, h); } }
      if (b.weak > 0.02) { g.fillStyle = 'rgba(255,226,110,' + (0.9 * b.weak).toFixed(3) + ')'; g.fillRect(a0, y, fw, h); }
      else if (b.hit > 0.02 && b.arm < 0.5) { g.fillStyle = 'rgba(255,255,255,' + (0.6 * b.hit).toFixed(3) + ')'; g.fillRect(a0, y, fw, h); }
    }
    if (lo > 0) { const mx = x0 + W * lo; g.fillStyle = ph > i + 1 ? 'rgba(255,255,255,.3)' : '#f4efe4'; g.beginPath(); g.moveTo(mx - 3.5, by - 5); g.lineTo(mx + 3.5, by - 5); g.lineTo(mx, by - 0.5); g.closePath(); g.fill(); } // where the next phase starts
  }
  if (st > 0) drawBarBreak(B, x0, W, by, H, open, st, al); else drawBarParts(B, b, x0, W, by + H + 6, al);
  g.restore(); g.globalAlpha = 1; g.textAlign = 'left';
}
function drawBarBreak(B, x0, W, by, H, open, st, al) { // EXPOSED in the crack, on a strip of gold that runs out from both ends
  const g = ctx, cy = by + H / 2 + open, h = open * 2 + 1, w = W * clamp(stagLeft(B) / (B.stagMax || 1), 0, 1), cx = x0 + W / 2, pu = 0.8 + 0.2 * Math.sin(G.t * 14);
  g.fillStyle = 'rgba(24,16,4,.9)'; g.fillRect(x0, cy - h / 2, W, h); g.fillStyle = 'rgba(255,205,70,' + pu.toFixed(3) + ')'; g.fillRect(cx - w / 2, cy - h / 2 + 1, w, h - 2);
  g.strokeStyle = '#fff3c4'; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < 2; k++) { const y = cy + (k ? h / 2 : -h / 2); for (let i = 0; i <= 26; i++) { const x = x0 + W * i / 26, j = ((i * 7919 + k * 31) % 5 - 2) * 0.9 * st; if (i) g.lineTo(x, y + j); else g.moveTo(x, y + j); } } g.stroke(); // the torn edges
  if (st > 0.6) { const s = 'EXPOSED' + (B.stagTxt ? '  ·  ' + B.stagTxt : ''), fn = showFont(14); const sw = showWidth(s, fn, 2.4); g.fillStyle = 'rgba(255,205,70,1)'; g.fillRect(cx - sw / 2 - 8, cy - h / 2 + 1, sw + 16, h - 2); showWord(s, cx - sw / 2, cy + 4.6, fn, 2.4, '#1c1204', 1, al); g.globalAlpha = al; }
}
function drawBarParts(B, b, x0, W, y, al) { // what can be broken off it, and how the last shot went
  const g = ctx; let x = x0; g.globalAlpha = al;
  if (B.kind === 'worm' && B.broke && B.d) for (let k = 1; k <= B.d.segs; k++) { // its plates, head to tail: a cracked one stays a weak spot
    const br = !!B.broke[k]; g.fillStyle = br ? '#ffb43c' : 'rgba(214,220,228,.5)'; g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 10, y); g.lineTo(x + 8, y + 7); g.lineTo(x, y + 7); g.closePath(); g.fill(); if (br) { g.strokeStyle = '#2a1602'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x + 6.5, y); g.lineTo(x + 4, y + 3.4); g.lineTo(x + 6, y + 4.4); g.lineTo(x + 3.6, y + 7); g.stroke(); } x += 12; }
  else if (B.kind === 'foundry') {
    for (let i = 0; B.legHp && i < 4; i++) { const br = !!(B.legBroke && B.legBroke[i]), hp = B.legHp[i]; b.leg[i] = Math.max(b.leg[i] || 0, hp || 0); drawBarPart(x, y, 0, br ? 0 : b.leg[i] ? clamp(hp / b.leg[i], 0, 1) : 1); x += 17; }
    if (B.gun) drawBarPart(x, y, 1, B.gunDead ? 0 : clamp(B.gunHp / (B.d.gunHp * (G.diff ? G.diff.hp : 1)), 0, 1));
  }
  const s = B.phaseT > 0 || b.arm > 0.05 ? 'ARMOURED' : b.weak > 0.05 ? 'WEAK SPOT' : ''; if (s) { g.globalAlpha = al * Math.min(1, B.phaseT > 0 ? 1 : (s === 'ARMOURED' ? b.arm : b.weak) * 2.5); g.textAlign = 'right'; g.font = '700 12px "Barlow Condensed", sans-serif'; g.fillStyle = s === 'ARMOURED' ? '#dce4ec' : '#ffdf6a'; g.fillText(s, x0 + W, y + 8); }
}
function drawBarPart(x, y, gun, f) { // a small leg or gun that empties as it is shot, struck through once it is gone
  const g = ctx, c = f <= 0 ? 'rgba(255,255,255,.22)' : f < 0.4 ? '#ffb43c' : '#d6dce4'; g.fillStyle = c;
  if (gun) { g.fillRect(x, y + 1, 7, 6); g.fillRect(x + 7, y + 2, 9, 1.6); g.fillRect(x + 7, y + 4.6, 9, 1.6); } else { g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + 5, y); g.lineTo(x + 9, y + 4); g.lineTo(x + 8, y + 7); g.lineTo(x + 12, y + 8); g.lineTo(x + 4, y + 8); g.lineTo(x + 5, y + 4.4); g.closePath(); g.fill(); }
  const w = gun ? 16 : 12; if (f > 0 && f < 1) { g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, y + 9.5, w, 2); g.fillStyle = c; g.fillRect(x, y + 9.5, w * f, 2); }
  else if (f <= 0) { g.strokeStyle = '#ff6a4a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y + 8.5); g.lineTo(x + w, y - 0.5); g.stroke(); }
}
