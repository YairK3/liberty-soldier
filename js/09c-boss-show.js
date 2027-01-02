/* ===================== the show round a boss fight: entrance, phase changes, staggers, death, the health bar =====================
   Called by 04i-colossi and 04i-bosskit; mini-bosses (04o-*) call the same functions with their own state object, which needs
   name, col, hp, max, ghost, phase, phases, kind, x, y (plus top = height in 2.5D, and intro: true for the full entrance and death).
   No words anywhere: camera, slow motion, shock rings, light and sound tell it, and the bar shows the state of the fight by its look.
     bossShowWake(B)      entrance: the camera goes to the boss, slow motion, one heavy beat (SHOW_K.beat). B.boss or B.intro only, once per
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
   (showCalm): the camera stays on the soldier. */
const SHOW_K = { wake: 3, beat: 1.15, inn: 0.6, out: 0.55, noSkip: 0.6, grace: 1, max: 9, slow: 0.3, blow: 0.13, rest: 2.3 };
const SHOW = {
  w: null, k: '', B: null, t: 0, T: 0, wt: 0, cam: false, noCam: false, skip: false, e: 0, e0: 0, mul: 1, owe: 0, rdt: 0, safeT: 0, slowT: 0, slowD: 1, slowK: 1,
  base: { x: 0, y: 0, z: 0 }, pose: { x: 0, v: 0, s: 0, on: false }, box: { x0: 0, x1: 0, v0: 0, v1: 0 }, seen: {}, rings: [], staged: null, stagedT: 0, rag: 0,
  bar: { B: null, tr: 1, hold: 0, last: 1, arm: 0, weak: 0, hit: 0, fill: 1, fade: 0, t: 0 }, barOn: 0, cine: false, y0: 10, barW: 0, mg: '', pads: null // pads: buttons already held when it began don't skip it
};
const showMQ = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
function showCalm() { return !SAVE.acc.kick || !!(showMQ && showMQ.matches); }
function showName(B) { return (B.d && B.d.name) || B.name || 'Giant'; }
function showCol(B) { return (B.d && B.d.col) || B.col || '#ff8a3a'; }
function showBig(B) { return !!(B.boss || B.intro); }
function bossShowCine() { return SHOW.k !== '' && SHOW.w === G.world && !G.player.dead && !(SHOW.skip && SHOW.e < 0.5); } // the picture belongs to the show: no crosshair, no markers
function bossShowSafe() { return SHOW.w === G.world && (SHOW.k !== '' || SHOW.safeT > 0); }
function showReset() { // a new mission, or back on the ship: nothing carries over
  bossCamOff(); const S = SHOW, b = S.bar;
  S.w = G.world; S.k = ''; S.B = S.staged = null; S.t = S.e = S.owe = S.rdt = S.safeT = S.slowT = 0; S.seen = {}; S.rings.length = 0; S.skip = false; S.pose.on = false;
  b.B = null;
}

/* ---------- what the fight calls ---------- */
function bossShowWake(B) {
  if (SHOW.w !== G.world) showReset();
  const p = G.player, id = B.kind || B.name || 'boss'; B.t0 = G.time || 0;
  if (!showBig(B) || SHOW.seen[id] || G.state !== 'play' || G.result || G.tut || G.range) return;
  SHOW.seen[id] = true; showBegin('wake', B, SHOW_K.wake);
  if (p.dead || p.dropT > 0) { SHOW.k = ''; return; } // on his way down: no camera to take
  if (B.kind === 'worm' && B.parts) SHOW.staged = B; // it comes up to show itself: updateBossShow
}
function bossShowPhase(B) {
  if (SHOW.w !== G.world) showReset();
  const at = showAt(B), kick = SAVE.acc.kick, p = G.player, d = Math.hypot(at.x - p.x, at.y - p.y) || 1;
  showRing(at, 760, 0.9, showCol(B)); showRing(at, 460, 0.7, '#fff2d8');
  coloDirt(at.x, at.y, 16, 260); addLight(at.x, at.y, 420, showRgb(showCol(B)), 0.5, 0.9);
  if (!SHOW.k) { SHOW.slowT = SHOW.slowD = 0.75; SHOW.slowK = 0.25; SHOW.owe = Math.max(SHOW.owe, STEP * 3); }
  G.shake = Math.max(G.shake, 16); G.kick.x = clamp(G.kick.x + (p.x - at.x) / d * 12 * kick, -14, 14); G.kick.y = clamp(G.kick.y + (p.y - at.y) / d * 12 * kick, -14, 14); // the roar shoves the camera
  if (V25.on) dirBlast(at.x, at.y, 200);
  AU.play('roar', 0, at.x, at.y); AU.play(B.kind === 'foundry' || (B.d && B.d.mach) ? 'dropalarm' : 'heavygrowl', 0, at.x, at.y); AU.play('bigboom', 0, at.x, at.y); AU.muffle(0.7);
}
function bossShowStagger(B, sec) { // the bar itself cracks open (bossBar): that is the message
  if (SHOW.w !== G.world) showReset();
  const at = showAt(B); B.stagMax = sec || B.stag || 1; B.stagEnd = G.t + B.stagMax;
  showRing(at, 420, 0.6, '#ffd75a'); G.shake = Math.max(G.shake, 10); addLight(at.x, at.y, 360, '255,215,110', 0.5, 0.9);
  if (!SHOW.k) { SHOW.slowT = SHOW.slowD = 0.35; SHOW.slowK = 0.35; SHOW.owe = Math.max(SHOW.owe, STEP * 3); }
  AU.play('shieldbreak', 0, at.x, at.y); AU.play('fracture', 0, at.x, at.y); AU.play('stagger', 0, at.x, at.y); AU.play('sting');
}
function stagLeft(B) { return B.dead ? 0 : B.stag != null ? Math.max(0, B.stag) : Math.max(0, (B.stagEnd || 0) - G.t); } // a mini-boss that keeps no count of its own still gets its timer
function bossShowDown(B) {
  if (SHOW.w !== G.world) showReset();
  const p = G.player, sec = Math.max(1, Math.round((G.time || 0) - (B.t0 || 0))), at = showAt(B);
  if (B.t0 != null && !G.tut && !G.range) { // the fastest kill per boss and difficulty, kept in the save
    const id = (B.kind || '').replace(/[^a-z]/g, '').slice(0, 16) + clamp(G.diffIdx | 0, 0, 3), L = SAVE.bossBest || (SAVE.bossBest = {}); if (!L[id] || sec < L[id]) L[id] = sec;
  }
  showRing(at, 900, 1, showCol(B)); SHOW.slowT = 0; SHOW.staged = null;
  if (!showBig(B) || G.state !== 'play' || G.result || p.dead || p.dropT > 0) return;
  showBegin('down', B, SHOW_K.max);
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
  if (S.k === 'wake') { const at = SHOW_K.beat; s = S.B.kind === 'worm' ? lerp(1, SHOW_K.slow, clamp((S.t - at - 0.1) / 0.4, 0, 1)) : lerp(0.7, SHOW_K.slow, clamp(S.t / 1.4, 0, 1)); s = lerp(1, s, clamp((S.T - S.t) / SHOW_K.out, 0, 1)); }
  else if (S.k === 'down') s = S.t < 0.75 ? SHOW_K.blow : S.wt && !S.skip ? lerp(0.75, 1, clamp(1 - (S.T - S.t) / SHOW_K.out, 0, 1)) : lerp(SHOW_K.blow, 0.95, clamp((S.t - 0.75) / 0.5, 0, 1));
  else if (S.slowT > 0) s = lerp(1, S.slowK, clamp(S.slowT / S.slowD * 1.6, 0, 1));
  return s;
}
function showBusy() { const S = SHOW; return S.k !== '' || S.slowT > 0 || S.safeT > 0 || S.rings.length > 0; }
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
  for (let i = S.rings.length - 1; i >= 0; i--) if ((S.rings[i].t += dt) > S.rings[i].T) S.rings.splice(i, 1);
  if (!S.k) return;
  G.flash = Math.max(0, Math.min(G.flash || 0, 0.25) - dt * 2.2); // the blasts' own flash would hang in the air at this speed
  const t0 = S.t, B = S.B; S.t += dt;
  if ((p.dead || G.result) && !S.skip) { S.skip = true; S.e0 = 0; S.T = Math.min(S.T, S.t + SHOW_K.out); } // the soldier died all the same, or the mission is decided
  for (const k of SHOW_PADS) if (BIND.down.has(k) && !S.pads.has(k)) bossShowSkip(); // pressed since it began
  if (S.k === 'wake' && t0 < SHOW_K.beat && S.t >= SHOW_K.beat && !S.skip) { const at = showAt(B); AU.play('bigboom', 0, at.x, at.y); AU.play(B.kind === 'foundry' ? 'mstep' : 'roar', 1, at.x, at.y); G.shake = Math.max(G.shake, 9); }
  if (S.k === 'down' && !S.wt && !S.skip && (S.t > 3.6 || (S.t > 1.5 && (B.deadT == null || B.deadT >= (B.kind === 'foundry' && V25.on ? 2.2 : 1.55))))) { // the last blast: white, then quiet
    const at = showAt(B); S.wt = S.t; S.T = S.t + SHOW_K.rest; blastFx(at.x, at.y, 150); showRing(at, 1000, 1.1, '#fff2d8'); G.shake = Math.max(G.shake, 22); AU.play('bigboom', 0, at.x, at.y); AU.play('heavy', 0, at.x, at.y); AU.muffle(3);
  }
  if (S.k === 'down' && S.wt && t0 < S.wt + 0.45 && S.t >= S.wt + 0.45 && !S.skip) AU.play('sting');
  const inn = showEase(S.t / SHOW_K.inn), out = showEase((S.T - S.t) / SHOW_K.out); S.e = S.noCam ? 0 : Math.min(Math.max(S.e0, inn), out);
  if (S.t >= S.T || S.t > SHOW_K.max) { if (S.k === 'wake') { S.bar.fill = 0; } S.k = ''; S.e = 0; S.safeT = SHOW_K.grace; S.skip = false; }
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
  const s = clamp(Math.min(VW * 0.8 / W, VH * 0.74 / H), s0 * (V25.on ? 0.3 : 0.6), s0 * (V25.on ? 1.2 : 1.45)), x = (q.x0 + q.x1) / 2, v = (q.v0 + q.v1) / 2, k = P.on ? 1 - Math.exp(-dt * 5) : 1;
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
function drawBossShow() { // last thing draw() does
  const S = SHOW, on = S.w === G.world && (G.state === 'play' || G.state === 'pause');
  const cine = on && bossShowCine(); if (cine !== S.cine) { S.cine = cine; $('hud').classList.toggle('cine', cine); }
  showMsgRoom(on);
  if (!on || !showBusy()) return;
  const g = ctx; g.save(); drawShowRings();
  if (S.k === 'down' && S.wt && !S.skip) { const f = S.t - S.wt, a = Math.min(f / 0.07, clamp(1 - (f - 0.22) / 1.1, 0, 1)) * 0.85 * SAVE.acc.flash; if (a > 0) { g.fillStyle = 'rgba(255,248,236,' + a.toFixed(3) + ')'; g.fillRect(0, 0, VW, VH); } }
  g.restore();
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

/* ---------- the health bar, top centre: one strip, no words. A gap at each phase change; steel grey = the shot did next to nothing, gold = a weak spot,
   cracked open along its length with gold running out of it = staggered ---------- */
function bossBarOf() { // whose bar shows: an awake colossus within 1600 (coloEngaged), else the mission's mini-boss
  const B = coloEngaged(); if (B) return B; const m = G.miniBoss, p = G.player;
  return m && !m.dead && m.hp > 0 && m.max > 0 && m.awake !== false && d2(m.x, m.y, p.x, p.y) < 1600 * 1600 ? m : null;
}
const SHOW_BARH = 34;
function showMsgRoom(on) { // the line at the top centre (10h-alerts) moves down under the bar
  const S = SHOW, has = on && S.barOn > 0; if (S.barOn > 0) S.barOn--;
  const mg = has ? SHOW_BARH + 'px' : ''; if (mg !== S.mg) { S.mg = mg; $('msg').style.marginTop = mg; }
}
function bossBar() {
  const B = bossBarOf(), S = SHOW, b = S.bar, g = ctx; bossHud(!!B); if (!B) { b.B = null; return; }
  S.barOn = 3; const f = clamp(B.hp / B.max, 0, 1), dt = b.B === B ? clamp(G.t - b.t, 0, 0.05) : 0; b.t = G.t;
  if (b.B !== B) { b.B = B; b.tr = b.last = f; b.arm = b.weak = b.hit = b.hold = 0; b.fade = 0; if (!S.seen[B.kind] || B.hp < B.max) b.fill = 1; }
  if (f < b.last - 0.0004) b.hold = 0.5; b.last = f; b.hold -= dt; if (b.hold <= 0) b.tr = Math.max(f, b.tr - 0.4 * dt); if (b.tr < f) b.tr = f; // the chunk just lost hangs on, then drains
  b.arm = Math.max(0, b.arm - dt * 2); b.weak = Math.max(0, b.weak - dt * 3.2); b.hit = Math.max(0, b.hit - dt * 9); b.fill = Math.min(1, b.fill + dt / 0.9); b.fade = Math.min(1, b.fade + dt * 5);
  const small = VH < 560, W = Math.round(clamp(VW * 0.4, 230, 540)), H = small ? 7 : 9, x0 = Math.round(VW / 2 - W / 2), y0 = S.y0, col = showCol(B), rgb = showRgb(col), al = b.fade;
  S.barW = W; const cuts = B.phases || BOSS_PH[B.kind] || [], n = cuts.length + 1, sl = stagLeft(B), st = sl > 0 ? clamp(Math.min(sl / 0.2, ((B.stagMax || sl + 1) - sl) / 0.12), 0, 1) : 0, roar = B.phaseT > 0;
  g.save(); g.globalAlpha = al;
  // the bar, a piece for each phase; a stagger cracks it open along its length
  const by = y0 + 5, open = 7 * st, fill = b.fill * b.fill * (3 - 2 * b.fill), sf = Math.min(f, fill), tr = Math.min(b.tr, fill); let hi = 1;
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
  }
  if (st > 0) drawBarBreak(B, x0, W, by, H, open, st);
  g.restore(); g.globalAlpha = 1; g.textAlign = 'left';
}
function drawBarBreak(B, x0, W, by, H, open, st) { // the crack: a strip of gold that runs out from both ends with the time left
  const g = ctx, cy = by + H / 2 + open, h = open * 2 + 1, w = W * clamp(stagLeft(B) / (B.stagMax || 1), 0, 1), cx = x0 + W / 2, pu = 0.8 + 0.2 * Math.sin(G.t * 14);
  g.fillStyle = 'rgba(24,16,4,.9)'; g.fillRect(x0, cy - h / 2, W, h); g.fillStyle = 'rgba(255,205,70,' + pu.toFixed(3) + ')'; g.fillRect(cx - w / 2, cy - h / 2 + 1, w, h - 2);
  g.strokeStyle = '#fff3c4'; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < 2; k++) { const y = cy + (k ? h / 2 : -h / 2); for (let i = 0; i <= 26; i++) { const x = x0 + W * i / 26, j = ((i * 7919 + k * 31) % 5 - 2) * 0.9 * st; if (i) g.lineTo(x, y + j); else g.moveTo(x, y + j); } } g.stroke(); // the torn edges
}
