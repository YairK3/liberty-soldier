/* Refrain: rules, effects and sound (registry: 04n-specials.js, docs/enemies.md, docs/aaa/enemy-refrain.md). Its art, both views, is in 07t-refrain25.js.
   The choir-leader of the Brood keeps 350-450 behind the others. Every few seconds it sings: 0.7 s of wind-up (state 3), then 3 s (state 4) in
   which the bugs within RFR.R mend, run faster and shrug off staggers. Any hit during those 3.7 s cuts the song and stuns it. Killing it makes
   the bugs it was driving falter. It never starts a fight: pressed, it backs off to the others, then cowers and lashes out.
   a.state is never 0 while it hunts: that keeps the shared code (search, tactics, losing your trail) off it, and it finds its own way (rfGo).
   A bug under its song carries rfS (which Refrain), rfM (seconds of mending left), rfD (driven until), rfN (no stagger until), rfC (deaf to other
   songs until), rfF (seconds of faltering left). Two songs never add up: a bug listens to one Refrain at a time. */
const RFR = { R: 260, wind: 0.7, song: 3, beat: 1, mend: 0.34, mendH: 0.08, fast: 0.18, linger: 2, keep: 400, near: 200, stun: 1.2, falter: 1.2, alone: 9, reach: 30, pops: [], cuts: [] };
const RFS = { lead: 1, wind: 3, sing: 4, back: 5, cower: 6, hide: 7, lash: 8, last: 9 }; // not 2: the shared code reads 2 as a charge
special('refrain', { name: 'Refrain', r: 18, hp: 190, speed: 96, dmg: 12, atk: 2, color: '#b0506a', dark: '#4a2030', keep: 420, armor: 0 }, {
  fac: 'bugs', ready: true, max: 3, weight: L => L >= 9 ? 6 : 5,
  init(a) { // every field up front, so all of them keep one shape
    a.sgT = rand(2, 4); a.scT = Math.random() * 0.5; a.gx = a.x; a.gy = a.y; a.rfn = 0; a.hurtN = 0; a.cx = a.x; a.cy = a.y; a.bkT = 0; a.alT = 0; a.beatT = 0; a.beats = 0; a.fan = 0; a.lashT = 0; a.voice = null; a.sawT = -9;
  },
  step: refrainStep,
  face(a, dt, dx, dy) {
    const st = a.state, mv = a.vx * a.vx + a.vy * a.vy > 400;
    const to = (st === RFS.back || st === RFS.hide || (st === RFS.lead && a.vx * dx + a.vy * dy < 0 && Math.hypot(dx, dy) < 330)) && mv ? Math.atan2(a.vy, a.vx) : Math.atan2(dy, dx); // turns its back only to run
    a.ang += angDiff(a.ang, to) * Math.min(1, dt * (st === RFS.sing ? 2 : 7));
  },
  hurt(a, dmg, kx, ky, quiet) { if (!quiet && dmg >= 5 && (a.state === RFS.wind || a.state === RFS.sing)) refrainCut(a, true); return dmg; },
  die(a) { refrainFall(a); },
  start() { RFR.pops.length = 0; RFR.cuts.length = 0; refrainLoad(); },
  tick: refrainTick,
  ground: refrainGround, air: refrainAir, lights: refrainLights, marks: refrainMarks,
  draw: a => refrainTop(a), // 07t-refrain25
});

/* which bugs a song reaches: not other Refrains, not the bosses, nothing underground */
function refrainHears(b, a) { return b !== a && b.hp > 0 && b.aggro && !b.under && !b.tut && !b.colo && !b.alpha && !b.big && b.type !== 'refrain' && b.type !== 'titan' && !b.d.mach && !b.d.coda; }
/* look round, twice a second: how many of the others are near, how many are hurt, and where to stand */
function refrainScan(a, p) {
  let n = 0, hurt = 0, cx = 0, cy = 0; const A = G.aliens;
  for (let i = 0; i < A.length; i++) { const b = A[i]; if (!refrainHears(b, a) || b.d.fly) continue; const q = d2(a.x, a.y, b.x, b.y); if (q > 650 * 650) continue;
    n++; cx += b.x; cy += b.y; if (q < RFR.R * RFR.R && b.hp < b.max * 0.92) hurt++; }
  a.rfn = n; a.hurtN = hurt; if (n) { a.cx = cx / n; a.cy = cy / n; }
  // behind the others as you see them, and out of your sight if a rock is handy; of five spots round there the best one
  const d = Math.hypot(a.x - p.x, a.y - p.y) || 1, wx = n ? a.cx : a.x, wy = n ? a.cy : a.y, th = Math.atan2(wy - p.y + (a.y - p.y) / d * 60, wx - p.x + (a.x - p.x) / d * 60);
  let best = -1e9;
  for (let i = 0; i < 5; i++) { const t = th + (i === 0 ? 0 : (i & 1 ? 1 : -1) * (i > 2 ? 0.75 : 0.38)), x = p.x + Math.cos(t) * RFR.keep, y = p.y + Math.sin(t) * RFR.keep; if (navBlocked(x, y, a.r + 4, false)) continue;
    const s = -Math.abs(t - th) * 0.7 - Math.hypot(x - a.x, y - a.y) / 420 + (lineOfSight(p.x, p.y, x, y) ? 0 : 0.45); if (s > best) { best = s; a.gx = x; a.gy = y; } }
  if (best === -1e9) { a.gx = a.x; a.gy = a.y; }
}
/* walk to (x, y) the way round obstacles; writes FLY */
function refrainGo(a, x, y, dt, s) {
  const d = Math.hypot(x - a.x, y - a.y); if (d < 14) return; FLY.s = s * Math.min(1, d / 40);
  const q = d > 36 ? navWaypoint(a, x, y, dt, FLY.s) : null; if (q) { x = q.x; y = q.y; }
  const l = Math.hypot(x - a.x, y - a.y) || 1; FLY.x = (x - a.x) / l; FLY.y = (y - a.y) / l;
}
function refrainStep(a, dt, p, dx, dy, dist, pAlive) {
  const spd = a.d.speed * G.diff.speed; FLY.x = FLY.y = FLY.s = 0; if (G.tut) { a.state = 0; return; }
  if (!a.state) { a.state = RFS.lead; a.stT = 0; a.scT = 0; }
  a.stT -= dt; a.sgT -= dt; a.scT -= dt; a.bkT -= dt;
  if (a.scT <= 0) { a.scT = 0.55; refrainScan(a, p); }
  switch (a.state) {
    case RFS.lead: {
      a.alT = a.rfn ? 0 : a.alT + dt;
      if (a.alT > 1.6) { a.state = RFS.hide; a.stT = RFR.alone; a.nest = refrainNest(a); break; } // the others are gone
      if (pAlive && dist < RFR.near) { if (a.bkT <= 0) { a.state = RFS.back; a.stT = 2.6; AU.play('chitter', 5, a.x, a.y); } else { a.state = RFS.cower; a.stT = 1.6; } break; }
      if (pAlive && a.sgT <= 0 && a.rfn && dist < 760 && d2(a.x, a.y, a.cx, a.cy) < 420 * 420 && refrainEars(a)) { a.state = RFS.wind; a.stT = RFR.wind; refrainVoice(a, 0); break; }
      if (dist > 520 || dist < 340 || d2(a.x, a.y, a.gx, a.gy) > 70 * 70) refrainGo(a, a.gx, a.gy, dt, spd * (dist > 900 ? 1.3 : 1));
      break; }
    case RFS.wind: if (!pAlive) { a.state = RFS.lead; break; } if (a.stT <= 0) { a.state = RFS.sing; a.stT = RFR.song; a.beatT = 0; a.beats = 0; } break;
    case RFS.sing: if (a.stT <= 0) { a.state = RFS.lead; a.sgT = rand(4.5, 6.5) * (a.hurtN > 2 ? 0.8 : 1); } break;
    case RFS.back: { // off to the others, or just away
      const cd = Math.hypot(a.cx - a.x, a.cy - a.y), far = a.rfn && cd > 90 && (a.cx - a.x) * dx + (a.cy - a.y) * dy < 0.3 * cd * dist;
      if (far) refrainGo(a, a.cx - dx / dist * 120, a.cy - dy / dist * 120, dt, spd * 1.55); else refrainGo(a, clamp(a.x - dx / dist * 150, 60, G.world.W - 60), clamp(a.y - dy / dist * 150, 60, G.world.H - 60), dt, spd * 1.55);
      if (dist > 340 || a.stT <= 0) { a.bkT = 7; a.state = dist < RFR.near + 30 ? RFS.cower : RFS.lead; a.stT = 2; a.scT = 0; a.sgT = Math.max(a.sgT, 0.8); } break; }
    case RFS.cower: // shrinks down where it is
      if (pAlive && dist < a.r + p.r + RFR.reach && a.atkT <= 0) { a.state = RFS.lash; a.stT = 0.45; a.to = RFS.cower; AU.play('growl', 0, a.x, a.y); break; }
      if (dist > RFR.near + 70 || !pAlive) { a.state = RFS.lead; a.scT = 0; } else if (a.stT <= 0 && a.bkT <= 0) { a.state = RFS.back; a.stT = 2.6; } break;
    case RFS.hide: { // alone: home to the nearest nest, but never for long
      if (a.rfn) { a.state = RFS.lead; a.alT = 0; break; }
      const n = a.nest; if (!n || n.dead || a.stT <= 0 || (pAlive && dist < 170 && a.bkT > 0)) { a.state = RFS.last; break; }
      const nx = n.x - (p.x - n.x) / (Math.hypot(p.x - n.x, p.y - n.y) || 1) * 90, ny = n.y - (p.y - n.y) / (Math.hypot(p.x - n.x, p.y - n.y) || 1) * 90; refrainGo(a, nx, ny, dt, spd * 1.3); break; }
    case RFS.lash: if (a.stT <= 0) { a.atkT = a.d.atk; a.lashT = 0.22; a.state = a.to || RFS.cower; a.stT = 0.8; AU.play('swing', 0, a.x, a.y); if (pAlive && dist < a.r + p.r + RFR.reach + 10) bugHit(a.d.dmg, a); } break;
    default: // last: nothing left to hide behind, it comes for you
      if (a.rfn && a.scT > 0.5) { a.state = RFS.lead; a.alT = 0; break; }
      if (pAlive && dist < a.r + p.r + RFR.reach - 8 && a.atkT <= 0) { a.state = RFS.lash; a.stT = 0.45; a.to = RFS.last; AU.play('growl', 0, a.x, a.y); break; }
      if (dist > a.r + p.r + 14) refrainGo(a, p.x, p.y, dt, spd * 1.35);
  }
}
function refrainNest(a) { let n = null, b = 1300 * 1300; for (const q of G.world.nests) if (!q.dead) { const d = d2(a.x, a.y, q.x, q.y); if (d < b) { b = d; n = q; } } return n; }
function refrainEars(a) { for (const b of G.aliens) if (refrainHears(b, a) && G.t >= (b.rfC || 0) && d2(a.x, a.y, b.x, b.y) < RFR.R * RFR.R) return true; return false; } // worth singing: someone is in reach and not already led
/* the song is cut: by a hit or a stun (shot = tell the player it worked) */
function refrainCut(a, shot) {
  if (a.state !== RFS.wind && a.state !== RFS.sing) return; a.state = RFS.lead; a.sgT = rand(5, 7); a.stT = 0; refrainHush(a);
  if (shot) { a.stun = Math.max(a.stun || 0, RFR.stun); RFR.pops.push({ x: a.x, y: a.y, t: 0, s: 'SONG BROKEN' }); AU.play('cpop', 0, a.x, a.y); }
  for (const b of G.aliens) if (b.rfS === a && b.rfM > 0) { b.rfM = 0; refrainSnap(a, b); }
}
/* it is dead: the bugs it was driving lose the beat */
function refrainFall(a) {
  refrainHush(a); let n = 0;
  for (const b of G.aliens) { if (b.rfS !== a || b.hp <= 0) continue; const led = b.rfM > 0 || b.rfD > G.t; b.rfM = 0; b.rfD = b.rfN = 0; b.rfS = null; if (!led) continue; n++; refrainSnap(a, b);
    b.rfF = RFR.falter; b.atkT = Math.max(b.atkT, 0.7); if (!tdHeavy(b) && b.type !== 'spewer' && !b.d.fly) { b.stag = Math.max(b.stag || 0, 0.3); b.bite = 0; } }
  if (n) RFR.pops.push({ x: a.x, y: a.y, t: 0, s: n > 1 ? n + ' BUGS FALTER' : 'BUG FALTERS' });
}
function refrainSnap(a, b) { if (RFR.cuts.length < 24) RFR.cuts.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, t: 0 }); } // the thread between them flies apart
/* every frame, after the bugs moved: songs, and what they do to each bug */
function refrainTick(dt) {
  const A = G.aliens, t = G.t;
  for (const a of A) { if (a.type !== 'refrain' || a.hp <= 0) continue;
    if (!a.aggro && a.state) a.state = 0;
    if (a.stun > 0 || a.air) refrainCut(a, false);
    const want = a.state === RFS.wind ? 1 - Math.max(0, a.stT) / RFR.wind : a.state === RFS.sing ? 1 : 0; a.fan += clamp(want - a.fan, -dt * 2.4, dt * 4); if (a.lashT > 0) a.lashT -= dt; // the plates
    if (a.state !== RFS.sing) continue;
    a.beatT -= dt; if (a.beatT > 0) continue; a.beatT = RFR.beat; a.beats++; refrainVoice(a, a.beats); // a beat: everyone in reach falls in, or stays in
    for (const b of A) if (refrainHears(b, a) && !(b.emerge > 0) && d2(a.x, a.y, b.x, b.y) < RFR.R * RFR.R) {
      if (b.rfS !== a) { if (t < (b.rfC || 0)) continue; b.rfS = a; }
      b.rfM = Math.min(RFR.beat + 0.05, a.stT); b.rfC = t + 3.5; b.rfD = t + b.rfM + RFR.linger; b.rfN = t + b.rfM + 0.4; }
  }
  for (const b of A) { if (b.hp <= 0) continue;
    if (b.rfF > 0) { b.rfF -= dt; b.x -= b.vx * 0.55 * dt; b.y -= b.vy * 0.55 * dt; } // faltering: held back
    if (!b.rfS) continue; const s = b.rfS;
    if (s.hp <= 0 || (!(b.rfM > 0) && t > b.rfD)) { b.rfS = null; b.rfM = 0; continue; }
    if (b.rfM > 0) { b.rfM -= dt; const k = tdHeavy(b) || b.type === 'spewer' ? RFR.mendH : RFR.mend; // fire keeps a wound open
      if (b.hp < b.max && !(b.burn > 0)) { b.hp = Math.min(b.max, b.hp + b.max * k / RFR.song * dt); if (Math.random() < dt * 5) { const q = part(b.x + rand(-b.r, b.r), b.y + rand(-b.r, b.r) * 0.6, 0, -rand(24, 46), rand(0.4, 0.7), rand(1.6, 2.6), '#ff9cc4', 0.98); q.add = 2; } } }
    if (t < b.rfN) b.stagCd = Math.max(b.stagCd || 0, t + 0.05);
    if (t < b.rfD && !(b.stun > 0) && !(b.stag > 0) && !(b.emerge > 0) && !b.air && !b.state) { b.x += b.vx * RFR.fast * dt; b.y += b.vy * RFR.fast * dt; } // driven on: not in a leap or a charge, those must stay as they are read
  }
  for (const L of [RFR.pops, RFR.cuts]) for (let i = L.length - 1; i >= 0; i--) if ((L[i].t += dt) > (L === RFR.pops ? 1.3 : 0.4)) L.splice(i, 1);
}

/* ---------- its voice ----------
   A chord of three hollow, slightly detuned tones that swells with every beat: its own, since no other sound may be mistaken for it. */
function refrainVoice(a, beat) {
  const C = AU.ctx; if (!C || !SAVE.sound || C.state !== 'running') return; const d = Math.hypot(a.x - G.cam.x, a.y - G.cam.y), v = d < 300 ? 1 : Math.pow(Math.max(0, 1 - (d - 300) / 1500), 1.5); if (v < 0.03) return;
  try { const t = C.currentTime, vol = 0.075 * v * (SAVE.vol == null ? 1 : +SAVE.vol) * (SAVE.sfxVol == null ? 1 : +SAVE.sfxVol), out = C.createGain(), pan = C.createStereoPanner(), lp = C.createBiquadFilter(), len = beat ? 1.25 : 0.85;
    pan.pan.value = clamp((a.x - G.cam.x) / (VW / 2 / SCALE), -1, 1) * 0.7; lp.type = 'lowpass'; lp.frequency.setValueAtTime(beat ? 1500 : 300, t); lp.frequency.linearRampToValueAtTime(beat ? 700 : 1700, t + len);
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(vol, t + (beat ? 0.12 : len * 0.9)); out.gain.linearRampToValueAtTime(0.0001, t + len + 0.1);
    const root = [174.6, 196, 233.1, 196][beat % 4];
    for (const [m, ty, g] of [[1, 'triangle', 0.6], [1.498, 'sine', 0.55], [2.012, 'triangle', 0.3], [2.99, 'sine', 0.18]]) { const o = C.createOscillator(), w = C.createGain(), l = C.createOscillator(), lg = C.createGain(); o.type = ty; o.frequency.setValueAtTime(root * m * (beat ? 1 : 0.7), t); if (!beat) o.frequency.linearRampToValueAtTime(root * m, t + len);
      l.frequency.value = 5.5 + m; lg.gain.value = root * m * 0.012; l.connect(lg); lg.connect(o.frequency); w.gain.value = g; o.connect(w); w.connect(lp); o.start(t); l.start(t); o.stop(t + len + 0.15); l.stop(t + len + 0.15); }
    lp.connect(out); out.connect(pan); pan.connect(C.destination); a.voice = out; } catch (e) { a.voice = null; }
}
function refrainHush(a) { const g = a.voice; a.voice = null; if (g && AU.ctx) { const t = AU.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.03); } }

/* ---------- effects, both views ---------- */
const RFC = '255,110,170'; // the colour of the song: nothing else in the game is this pink
function refrainTopZ(a) { return a.r * 2.2; } // height of the middle of the fan
function refrainGround(vis) { // the pulse ring under a singer: its reach, and a wave running out with every beat
  if (V25.on) for (const a of G.aliens) if (a.type === 'refrain' && a.fan > 0.05 && a.hp > 0 && vis(a.x, a.y, 90)) sw25Hook(refrain25Shade, a, v25Z(a));
  for (const a of G.aliens) { if (a.type !== 'refrain' || a.hp <= 0 || (a.state !== RFS.wind && a.state !== RFS.sing) || !vis(a.x, a.y, RFR.R + 40)) continue;
    const wind = a.state === RFS.wind, f = wind ? 1 - clamp(a.stT / RFR.wind, 0, 1) : 1, R = RFR.R, al = wind ? f : Math.min(1, a.stT / 0.25); ctx.save(); ctx.translate(a.x, a.y + v25Lift(v25Z(a))); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, R); g.addColorStop(0, `rgba(${RFC},${0.1 * al})`); g.addColorStop(0.7, `rgba(${RFC},${0.04 * al})`); g.addColorStop(1, `rgba(${RFC},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(${RFC},${0.55 * al})`; ctx.lineWidth = 2; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -G.t * 26; ctx.beginPath(); ctx.arc(0, 0, wind ? R * (0.25 + 0.75 * f) : R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (!wind) for (let k = 0; k < 3; k++) { const u = (RFR.beat - a.beatT) / RFR.beat - k * 0.07; if (u <= 0 || u >= 1) continue; const q = 1 - (1 - u) * (1 - u), r = 14 + (R - 14) * q, n = 96, am = 5 * (1 - u); // three strings of a wave, trembling
      ctx.strokeStyle = `rgba(${RFC},${(0.75 - k * 0.2) * (1 - u) * al})`; ctx.lineWidth = 2.4 * (1 - u) + 1; ctx.beginPath(); for (let i = 0; i <= n; i++) { const th = i / n * TAU, rr = r + Math.sin(th * 14 + G.t * 30) * am; if (i) ctx.lineTo(Math.cos(th) * rr, Math.sin(th) * rr); else ctx.moveTo(Math.cos(th) * rr, Math.sin(th) * rr); } ctx.stroke(); }
    ctx.restore(); }
}
/* one thread: a slack string from the fan to the bug, swinging like a plucked one, with beads of light running along it */
function refrainThread(g, x0, y0, x1, y1, al, seed, beads) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w = 7 * Math.sin(G.t * 21 + seed), sag = V25.on ? l * 0.09 : 0, n = Math.max(6, Math.min(16, l / 18 | 0));
  const px = u => x0 + dx * u + nx * w * Math.sin(u * Math.PI * 3), py = u => y0 + dy * u + ny * w * Math.sin(u * Math.PI * 3) + sag * 4 * u * (1 - u);
  g.beginPath(); g.moveTo(x0, y0); for (let i = 1; i <= n; i++) g.lineTo(px(i / n), py(i / n));
  g.strokeStyle = `rgba(${RFC},${0.22 * al})`; g.lineWidth = 7; g.stroke(); g.strokeStyle = `rgba(255,190,220,${0.75 * al})`; g.lineWidth = 1.6; g.stroke();
  if (beads) { g.fillStyle = `rgba(255,225,240,${0.95 * al})`; for (let k = 0; k < 3; k++) { const u = (G.t * 0.9 + k / 3 + seed * 0.37) % 1; g.beginPath(); g.arc(px(u), py(u), 2.6, 0, TAU); g.fill(); } }
}
function refrainAir(vis) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const b of G.aliens) { if (b.hp <= 0) continue; const s = b.rfS, bz = v25Lift(v25Z(b) + b.r * 0.7);
    if (s && b.rfM > 0 && s.hp > 0 && (vis(b.x, b.y, 40) || vis(s.x, s.y, 60))) refrainThread(ctx, s.x, s.y + v25Lift(v25Z(s) + refrainTopZ(s)), b.x, b.y + bz, Math.min(1, b.rfM * 4), b.leg0 || (b.leg0 = 1 + Math.random() * 6), true);
    if (!vis(b.x, b.y, 40)) continue;
    if (s && G.t < b.rfD) { const k = b.rfM > 0 ? 1 : Math.min(1, (b.rfD - G.t) / 0.6) * 0.6, r = b.r * 1.35 + 2 * Math.sin(G.t * 9 + b.r); ctx.strokeStyle = `rgba(${RFC},${0.7 * k})`; ctx.lineWidth = 2; const a0 = G.t * 3; ctx.beginPath(); // two arcs round the feet of a driven bug
      ctx.arc(b.x, b.y + v25Lift(v25Z(b)), r, a0, a0 + 1.9); ctx.moveTo(b.x + Math.cos(a0 + Math.PI) * r, b.y + v25Lift(v25Z(b)) + Math.sin(a0 + Math.PI) * r); ctx.arc(b.x, b.y + v25Lift(v25Z(b)), r, a0 + Math.PI, a0 + Math.PI + 1.9); ctx.stroke(); }
  }
  for (const c of RFR.cuts) { const f = c.t / 0.4, z0 = v25Lift(groundZ(c.x0, c.y0) + 36), z1 = v25Lift(groundZ(c.x1, c.y1) + 10), h = 0.5 - f * 0.5; // a snapped thread runs back to both ends
    const mx = (u) => c.x0 + (c.x1 - c.x0) * u, my = u => c.y0 + z0 + (c.y1 + z1 - c.y0 - z0) * u; refrainThread(ctx, c.x0, c.y0 + z0, mx(h), my(h), 1 - f, 1, false); refrainThread(ctx, c.x1, c.y1 + z1, mx(1 - h), my(1 - h), 1 - f, 2, false); }
  ctx.restore();
}
function refrainLights(L, E, vis) {
  for (const a of G.aliens) { if (a.hp <= 0) continue;
    if (a.type === 'refrain') { if (!vis(a.x, a.y, 300) || a.emerge > 0) continue; const f = a.fan || 0, pu = a.state === RFS.sing ? 0.75 + 0.25 * Math.sin((RFR.beat - a.beatT) * Math.PI) : 1, y = a.y + v25Lift(v25Z(a) + refrainTopZ(a) * 0.8);
      L(a.x, a.y, 70 + 150 * f * pu, '255,90,150', 0.25 + 0.25 * f * pu); if (f > 0.05) E(a.x, y, 24 + 26 * f * pu, '255,60,140', 0.24 * f * pu); } // low, so the plates themselves stay the brightest thing
    else if (a.rfM > 0 && vis(a.x, a.y, 60)) E(a.x, a.y + v25Lift(v25Z(a)), a.r * 1.5, '255,90,160', 0.2); }
}
/* over everything: its sign and health bar, so it always reads as the one to shoot first, and the words when a song breaks */
function refrainMarks() {
  ctx.save(); ctx.textAlign = 'center';
  for (const a of G.aliens) { if (a.type !== 'refrain' || a.hp <= 0 || a.emerge > 0 || !(a.aggro || a.hp < a.max)) continue; const x = w2sx(a.x), y = w2sy(a.y, v25Z(a) + (V25.on ? a.r * 3.5 : 0)) - (V25.on ? 8 : a.r * 2.1 * SCALE + 6); if (x < -40 || y < -20 || x > VW + 40 || y > VH + 60) continue;
    const sing = a.state === RFS.wind || a.state === RFS.sing, w = 46, s = sing ? 1.15 + 0.12 * Math.sin(G.t * 18) : 1;
    ctx.fillStyle = 'rgba(8,12,18,.85)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 7); ctx.fillStyle = '#ff6ea8'; ctx.fillRect(x - w / 2, y, w * clamp(a.hp / a.max, 0, 1), 5);
    ctx.save(); ctx.translate(x, y - 13); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(10, 0); ctx.lineTo(0, 11); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fillStyle = sing ? '#ff6ea8' : 'rgba(14,16,24,.92)'; ctx.fill(); ctx.strokeStyle = sing ? '#fff' : '#ff6ea8'; ctx.lineWidth = 1.8; ctx.stroke(); // a diamond with its fan in it
    ctx.strokeStyle = sing ? '#2a0a1a' : '#ff9cc4'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = -1; i <= 1; i++) { ctx.moveTo(0, 5); ctx.lineTo(i * 4, i ? -3 : -5.5); } ctx.stroke(); ctx.restore(); }
  for (const q of RFR.pops) { const f = q.t / 1.3, x = w2sx(q.x), y = w2sy(q.y, groundZ(q.x, q.y) + 60) - 26 - f * 22; ctx.globalAlpha = Math.min(1, (1 - f) * 3); ctx.font = '700 17px "Barlow Condensed", sans-serif'; ctx.strokeStyle = 'rgba(8,12,18,.9)'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(q.s, x, y); ctx.fillStyle = '#ffb0d0'; ctx.fillText(q.s, x, y); }
  ctx.restore();
}
