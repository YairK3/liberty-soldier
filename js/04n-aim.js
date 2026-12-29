/* combat feel: aiming, crosshair, hit marks, damage direction (docs/feel.md). Both views.
   Steady aim (right mouse, LT): AIM.k eases 0..1 while it is held. The camera looks further toward the cursor (aimLead), the shot
     cone narrows (aimSpread), the crosshair settles faster and a hurt arm sways less; the price is walking speed (aimWalk), and
     sprinting lowers the gun. The camera moves along the line from the soldier to the cursor, so the aim never turns by itself.
   What the shot will do: aimLook(p, dt), once per step after p.ang is known, walks the line of fire to the first rock, cliff or building and
     the first enemy on it. The laser ends there (aimLaser) and the crosshair says so.
   Crosshair: the gap is the real spread cone at the cursor's distance (aimCone); recoil (G.bloom) pushes the arms out on top of it.
     Cross = rifles and small arms, ring = shotgun and flamethrower, dot with side ticks = precision, three ticks and a ring on the
     ground = explosives (the ring is the blast radius where the round goes off). Dim = out of range or something is in the way (a
     small X marks where the shot stops). Red = the blast would reach you, or colonists stand in the line of fire. The centre dot turns
     amber on an enemy the shot will reach, hollow when his armour there would stop it.
   Hit marks: aimHit(a, kind) for one hit, aimBlast(x, y, r, kills) after a blast of your own. One mark per kind that pops again on
     every hit, so 15 hits a second pulse instead of piling up. Shapes differ, not only colours: X hit, slash half damage, barred ring
     ricochet, diamond weak point; a kill adds four red wedges that fly apart, a ring on top for heavies. A thin arc on the left shows
     the health of the heavy you are hitting and the chunk just taken.
   Damage direction: aimHurt(sx, sy, dmg) fills HITDIR; hits from the same side join into one arrow that grows with the damage.
   Pad: aimPad(ax, ay): dead zone, and the reticle turns slower across enemies (SAVE.controls.assist). */
const AIM = {
  k: 0, e: 0, w: null, p: null,   // steady aim (eased, and the raw timer), the mission and soldier this state belongs to
  at: -9, D: 0, reach: 0, len: 0, past: 0, wall: false, block: false, out: false, // line of fire: when it was worked out, cursor distance, range, free length (from the body)
  foe: null, hard: false, danger: false, friend: false, bx: 0, by: 0, // first enemy on it, armour stops it, blast reaches you, colonists; where an explosive goes off
  dr: 0, tg: null, tgT: 0, tgHp: 0 // drawn heading of heavy guns; the heavy in the health arc
};
const AIMK = { in: 0.18, off: 0.13, lead: 0.5, zoom: 0.88, spread: 0.6, walk: 0.62, settle: 22, sway: 0.5, lag: 19, lagMax: 0.3 };
const AIM_MARK = { bounce: { t: 0, n: 0, pop: 0 }, half: { t: 0, n: 0, pop: 0 }, hit: { t: 0, n: 0, pop: 0 }, crit: { t: 0, n: 0, pop: 0 }, kill: { t: 0, n: 0, pop: 0, big: false } }; // weakest first: the last live one is drawn
const AIM_LIFE = { bounce: 0.2, half: 0.18, hit: 0.18, crit: 0.24, kill: 0.4 };
const AIM_COL = { bounce: '#c3cfdd', half: '#c3cfdd', hit: '#ffffff', crit: '#ffbf42' };

/* ---------- steady aim ---------- */
/* once per step from updateZoom: eases everything here and returns the zoom factor */
function aimStep(p, dt) {
  const A = AIM;
  if (A.w !== G.world || A.p !== p) { A.w = G.world; A.p = p; A.e = A.k = 0; A.at = -9; A.dr = p.ang; A.tg = null; aimClear(); }
  if (p.dead) aimClear();
  const on = mouse.focus && !p.dead && !p.mech && !p.car && !p.emp && !p.sprint && !G.menu.ready;
  A.e = clamp(A.e + (on ? dt / AIMK.in : -dt / AIMK.off), 0, 1); A.k = A.e * A.e * (3 - 2 * A.e);
  if (A.k > 0) G.bloom = Math.max(0, G.bloom - dt * AIMK.settle * A.k);
  for (const q in AIM_MARK) { const m = AIM_MARK[q]; if (m.t > 0) { m.t -= dt; m.pop *= 1 - 15 * dt; } }
  if (A.tgT > 0) { A.tgT -= dt; const a = A.tg; if (a) A.tgHp += (Math.max(0, a.hp) - A.tgHp) * (A.tgT < 0.75 ? 8 * dt : 0); } // the chunk just taken stays white for a moment
  for (const h of HITDIR) if (h.t > 0) {
    h.t -= dt; h.age += dt;
    const dx = h.x - p.x, dy = h.y - p.y; if (dx * dx + dy * dy > 1600) h.ang = Math.atan2(dy, dx); // keeps pointing there while you run
  }
  return 1 + (AIMK.zoom - 1) * A.k;
}
function aimClear() { for (const q in AIM_MARK) AIM_MARK[q].t = 0; AIM.tgT = 0; for (const h of HITDIR) h.t = 0; }
/* how far the camera leads toward the cursor: share of the cursor's distance from the middle of the screen (0.22 normally) */
function aimLead() { return 0.22 + (AIMK.lead - 0.22) * AIM.k; }
function aimSpread() { return 1 + (AIMK.spread - 1) * AIM.k; }
function aimWalk() { return 1 + (AIMK.walk - 1) * AIM.k; }
/* the whole angle shots of this gun scatter over right now. Every shot on foot asks aimOff, the crosshair draws aimCone: they can't disagree.
   gunMul = the cone opening in a burst (04n-gun), diveSteady = firing from a dive or lying down (04n-dive) */
function aimCone(d) {
  const w = curWeapon(); return (d.spread || 0) * (injured('arm') ? INJ.armSpread : 1) * aimSpread() * gearMul('spread', G.player, w) *
    (typeof gunMul === 'function' && w.def === d ? gunMul(w) : 1) * (typeof diveSteady === 'function' ? diveSteady(G.player) : 1);
}
function aimOff(d) { return (Math.random() - 0.5) * aimCone(d); }
function aimBloom() { return typeof gunBloom === 'function' ? Math.max(0, G.bloom - gunBloom(curWeapon())) : G.bloom; } // the part of the bloom that isn't in the cone already

/* ---------- the line of fire ---------- */
/* buildings that stop your rounds, as updateBullets has them. The nearest on the line shortens A.len; the shot only counts as blocked when you point past the building, not at it */
function aimSolid(x0, y0, ca, sa, x, y, R) {
  const A = AIM, dx = x - x0, dy = y - y0, t = dx * ca + dy * sa, o = dx * sa - dy * ca; if (t < 0 || Math.abs(o) >= R) return;
  const h = Math.sqrt(R * R - o * o), l = Math.max(0, t - h); if (l + 20 < A.len) { A.len = l + 20; A.past = t + h + 28; }
}
function aimLook(p, dt) {
  const A = AIM, d = curWeapon().def, ca = Math.cos(p.ang), sa = Math.sin(p.ang), m = aimPoint(1e5), bl = d.blast;
  if (d.heavy || d.lock || d.w2) { // a heavy gun swings a moment behind the crosshair. Drawn only: the shot goes where the laser points
    A.dr += angDiff(A.dr, p.ang) * (1 - Math.exp(-dt * (mouse.down ? 60 : AIMK.lag)));
    const l = clamp(angDiff(p.ang, A.dr), -AIMK.lagMax, AIMK.lagMax); A.dr = p.ang + l; poseSlot(p, 'aim').r = Math.abs(l) < 0.004 ? 0 : l;
  } else { A.dr = p.ang; poseSlot(p, 'aim').r = 0; }
  A.at = G.t; A.D = Math.hypot(m.x - p.x, m.y - p.y);
  const x0 = p.x + ca * 20, y0 = p.y + sa * 20, L0 = w2RayEnd(x0, y0, ca, sa, d.range); // rocks, and cliffs in 2.5D
  A.reach = 20 + d.range; A.len = 20 + L0; A.past = A.len + 24;
  const W = G.world;
  for (const n of W.nests) if (n.fab || n.spire && !n.dead) aimSolid(x0, y0, ca, sa, n.x, n.y, n.fab ? FAB_R : SPIRE_R);
  if (W.tower && !W.tower.dead) aimSolid(x0, y0, ca, sa, W.tower.x, W.tower.y, W.tower.r);
  if (W.heart && !W.heart.dead) aimSolid(x0, y0, ca, sa, W.heart.x, W.heart.y, W.heart.r);
  if (W.outposts && !d.flame) for (const q of W.outposts) if (q.k !== 'fort' && !q.dead) aimSolid(x0, y0, ca, sa, q.x, q.y, OUT_DEF[q.k].solid);
  const L = A.len - 20; A.wall = L < d.range - 8; A.out = A.D > A.reach + 12; A.block = A.wall && A.past < A.D;
  let ft = L, foe = null; // the first enemy on the line, before the wall
  for (let i = 0; i < G.aliens.length; i++) {
    const a = G.aliens[i]; if (a.hp <= 0 || a.emerge > 0 || a.under) continue;
    const dx = a.x - x0, dy = a.y - y0, t = dx * ca + dy * sa, R = a.r + 3; if (t < -R - 20 || t - R > ft || Math.abs(dx * sa - dy * ca) > R) continue;
    if (a.stalk && !stalkerSeen(a)) continue; // the crosshair doesn't give a cloaked one away
    if (G.world.h25 && !s25RayHits(a, Math.max(0, t))) continue;
    ft = Math.max(0, t - R); foe = a;
  }
  A.foe = foe; A.hard = !!foe && !bl && d.pen != null && !foe.colo && armorFrom(foe, p.x, p.y) > d.pen;
  A.danger = A.friend = false;
  let stop = Math.min(L, foe ? ft : L);
  if (bl) {
    const want = d.lock ? d.range : clamp(A.D - 20, bl.r + 20, d.range); // as armAt
    const b = Math.min(want, stop) + 20; A.bx = p.x + ca * b; A.by = p.y + sa * b; stop = b - 20;
    A.danger = b < bl.r + p.r;
  }
  const E = G.world.evac;
  if (E && E.cols) for (const c of E.cols) if (c.st === 'run') {
    const dx = c.x - x0, dy = c.y - y0, t = dx * ca + dy * sa;
    if (t > 0 && t < stop && Math.abs(dx * sa - dy * ca) < c.r + 4 || bl && d2(c.x, c.y, A.bx, A.by) < (bl.r + c.r) ** 2) { A.friend = true; break; }
  }
}
/* where the laser ends: the aim point, or the rock in front of it */
function aimLaser() {
  const t = aimPoint(attLaser()), A = AIM, p = G.player;
  if (A.wall && G.t - A.at < 0.05) { const D = Math.hypot(t.x - p.x, t.y - p.y); if (D > A.len) { t.x = p.x + (t.x - p.x) * A.len / D; t.y = p.y + (t.y - p.y) * A.len / D; } }
  return t;
}

/* ---------- hit marks ---------- */
function aimHit(a, kind) {
  if (!kind) return;
  const kill = !!a && a.hp <= 0, h = G.hitMark; h.t = 0.18; h.kill = kill; h.kind = kind;
  aimMark(kind, 1);
  if (!a) return;
  const big = !!(a.d.hvy || a.big || a.alpha || a.r >= 19);
  if (kill) { AIM_MARK.kill.big = big || AIM_MARK.kill.t > 0.2 && AIM_MARK.kill.big; aimMark('kill', 1); }
  if (big && !a.colo) { // a colossus has its own bar
    if (AIM.tg !== a || AIM.tgT <= 0) { AIM.tg = a; AIM.tgHp = a.aimHp != null ? a.aimHp : a.max; }
    a.aimHp = a.hp; AIM.tgT = 1.1;
  }
}
function aimMark(kind, n) { const m = AIM_MARK[kind]; if (!m) return; m.n = m.t > 0 ? m.n + n : n; m.t = AIM_LIFE[kind]; m.pop = 1; }
/* after one of your grenades or rockets went off: what it did, as one mark. k0 = G.kills before it */
function aimBlast(x, y, r, k0) {
  let big = null;
  for (const a of G.aliens) if (a.flash > 0.03 && d2(a.x, a.y, x, y) < (r + a.r + 4) ** 2 && (!big || a.r > big.r)) big = a;
  if (big) aimHit(big, 'hit'); // heavies: the health arc too
  const k = G.kills - k0 - (big && big.hp <= 0 ? 1 : 0); if (k > 0) { G.hitMark.t = 0.18; G.hitMark.kill = true; aimMark('kill', k); }
}

/* ---------- damage direction ---------- */
function aimHurt(sx, sy, dmg) {
  const p = G.player, ang = Math.atan2(sy - p.y, sx - p.x); let q = null;
  for (const h of HITDIR) if (h.t > 0 && Math.abs(angDiff(h.ang, ang)) < 0.6) { q = h; break; }
  if (q) { const f = clamp(q.t / q.max, 0, 1); q.amt = Math.min(80, q.amt * f + dmg); if (dmg > 2) q.age = Math.min(q.age, 0.05); }
  else { for (const h of HITDIR) if (!q || h.t < q.t) q = h; q.amt = dmg; q.age = 0; } // a free one, else the oldest
  q.ang = ang; q.x = sx; q.y = sy; q.max = q.t = 0.7 + Math.min(0.6, q.amt / 60);
}
/* red arrows round the soldier toward whatever hurt him: they land with a snap, are wider for more damage and fade out */
function drawHitMarkers(dt, sx = 0, sy = 0) {
  const p = G.player; let px, py;
  for (const h of HITDIR) {
    if (h.t <= 0) continue;
    if (px == null) { px = w2sx(p.x, sx); py = w2sy(p.y, v25Z(p), sy); }
    const s = clamp(h.amt / 40, 0, 1), f = clamp(h.t / h.max, 0, 1), a = Math.atan2(Math.sin(h.ang) * V25.KY, Math.cos(h.ang)), hw = 0.13 + 0.25 * s;
    const R = 84 + 22 * Math.max(0, 1 - h.age / 0.09), tip = R + 13 + 12 * s;
    ctx.globalAlpha = Math.min(1, f * 1.7) * (0.65 + 0.35 * s);
    ctx.beginPath(); ctx.arc(px, py, R, a - hw, a + hw); ctx.lineTo(px + Math.cos(a) * tip, py + Math.sin(a) * tip); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#090d14'; ctx.stroke();
    ctx.fillStyle = s > 0.6 ? '#ff2a1c' : '#ff4a38'; ctx.fill();
    if (h.age < 0.12) { ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffe3cc'; ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

/* ---------- crosshair ---------- */
function aimShape(d) { return d.blast ? 'blast' : d.pellets || d.flame ? 'ring' : !d.arc && (d.spread || 0) <= 0.02 ? 'dot' : 'cross'; }
function aimTicks(x, y, gx, gy, len, top) { // the arms, from the cone's edge outward
  ctx.moveTo(x - gx - len, y); ctx.lineTo(x - gx, y); ctx.moveTo(x + gx, y); ctx.lineTo(x + gx + len, y);
  ctx.moveTo(x, y + gy); ctx.lineTo(x, y + gy + len); if (top) { ctx.moveTo(x, y - gy - len); ctx.lineTo(x, y - gy); }
}
function aimStroke(col, w, a) { ctx.globalAlpha = a; ctx.lineWidth = w + 2.2; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke(); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); } // dark outline: readable on snow and explosions
function drawCrosshair() {
  const p = G.player, A = AIM; let x = mouse.sx, y = mouse.sy;
  if (p.sway && !p.dead) { // hurt arm: the crosshair wobbles round the soldier with the aim
    const px = w2sx(p.x), py = w2sy(p.y, v25Z(p) + V25.AIM_Z), c = Math.cos(p.sway), s = Math.sin(p.sway), ox = x - px, oy = y - py;
    x = px + ox * c - oy * s; y = py + ox * s + oy * c;
    ctx.strokeStyle = 'rgba(255,90,70,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mouse.sx, mouse.sy, 4, 0, TAU); ctx.moveTo(mouse.sx, mouse.sy); ctx.lineTo(x, y); ctx.stroke(); // a faint mark where you point, tied to where the shot goes
  }
  ctx.lineCap = 'butt';
  const wp = !CM.ready && !p.mech && !p.car && !p.emp && p.dropT <= 0 ? curWeapon() : null, d = wp && wp.def, live = !!wp && G.t - A.at < 0.05, bl = wp ? aimBloom() : G.bloom;
  let R = 22 + bl; // of the magazine ring
  if (!wp) { // a strike beacon in hand, or a vehicle's guns
    const col = CM.ready ? CM.ready.tint : '#fff';
    ctx.beginPath(); ctx.arc(x, y, 9 + bl, 0, TAU); aimTicks(x, y, 5 + bl, 5 + bl, 10, true); aimStroke(col, 2, 1); aimDot(x, y, col, 1);
  } else {
    const kind = aimShape(d), bad = live && (A.danger || A.friend), dim = live && (A.block || A.out), al = dim ? 0.5 : 1, col = bad ? '#ff4a38' : '#fff';
    const cone = Math.min(90, Math.min(A.D, A.reach) * Math.tan(aimCone(d) / 2) * SCALE), g = Math.max(4.5, cone), w = d.heavy ? 2.4 : 1.8;
    ctx.beginPath();
    if (kind === 'ring') { // the pattern's edge, in four pieces
      const r = Math.max(9, cone) + bl * 0.5; R = Math.max(R, r + 7);
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; ctx.moveTo(x + Math.cos(a - 0.42) * r, y + Math.sin(a - 0.42) * r * V25.KY); ctx.ellipse(x, y, r, r * V25.KY, 0, a - 0.42, a + 0.42); }
    } else if (kind === 'dot') { const o = 10 + bl; aimTicks(x, y, o, o, 6, false); }
    else if (kind === 'blast') { const o = 7 + bl; if (live) aimRing(bad, A.block); ctx.beginPath(); aimTicks(x, y, o, o, 6, false); }
    else { const len = d.oneHand ? 5 : 8; aimTicks(x, y, g + bl, g * V25.KY + bl, len, !d.heavy); R = Math.max(R, g + bl + len + 5); }
    aimStroke(col, w, al);
    const on = live && A.foe && !A.block; aimDot(x, y, bad ? col : on ? A.hard ? '#aeb9c6' : '#ffb347' : '#fff', kind === 'dot' || on ? 1.6 : 1, on && A.hard);
    if (live && A.block) { // where the shot stops
      const c = Math.cos(p.ang), s = Math.sin(p.ang), l = A.len - 5, wx = p.x + c * l, wy = p.y + s * l, bx = w2sx(wx), by = w2sy(wy, groundZ(wx, wy) + V25.AIM_Z);
      ctx.beginPath(); ctx.moveTo(bx - 5, by - 5); ctx.lineTo(bx + 5, by + 5); ctx.moveTo(bx - 5, by + 5); ctx.lineTo(bx + 5, by - 5); aimStroke('#ffd9b8', 2.2, 1);
    }
    ctx.globalAlpha = 1; aimAmmo(x, y, R, p, wp);
  }
  ctx.globalAlpha = 1;
  aimDrawMarks(x, y, R);
}
function aimDot(x, y, col, r, hollow) {
  ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2); ctx.fillStyle = col;
  if (hollow) { ctx.fillRect(x - 3, y - 3, 6, 6); ctx.fillStyle = '#0a0e14'; ctx.fillRect(x - 1.7, y - 1.7, 3.4, 3.4); } else ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
/* the blast radius on the ground where the round will go off */
function aimRing(bad, block) {
  const A = AIM, r = curWeapon().def.blast.r * SCALE, cx = w2sx(A.bx), cy = w2sy(A.by, groundZ(A.bx, A.by));
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * V25.KY, 0, 0, TAU); ctx.globalAlpha = bad ? 0.9 : 0.3; ctx.lineWidth = bad ? 2.5 : 1.5; ctx.strokeStyle = bad ? '#ff4a38' : block ? '#ffb07a' : '#ffe2b8'; ctx.stroke();
}
/* magazine or reload arc on the right of the crosshair, filling bottom to top */
function aimAmmo(x, y, R, p, wp) {
  const d = wp.def, bl = R - 22; if (d.w2 && w2Cross(x, y, bl, p, wp) || d.cross && d.cross(x, y, bl, p, wp)) return; // charge, heat or clip ring (04e-weapons2)
  if (!(d.mag > 1 || p.reloadT > 0)) return;
  const a0 = Math.PI * 0.38, span = Math.PI * 0.76, rel = p.reloadT > 0, f = rel ? 1 - p.reloadT / (p.reloadMax || d.reload) : wp.ammo / d.mag;
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, a0 - span, a0); ctx.stroke();
  if (f > 0) { ctx.strokeStyle = rel ? '#ffd23c' : f <= 0.25 ? '#ff5a4a' : 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, R, a0, a0 - span * clamp(f, 0, 1), true); ctx.stroke(); }
  if (!rel && wp.ammo === 0) {
    const s = wp.mags > 0 ? 'RELOAD [' + controlLabel('KeyR') + ']' : 'NO AMMO';
    ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(s, x, y + 40 + bl); ctx.fillStyle = '#ff5a4a'; ctx.fillText(s, x, y + 40 + bl);
  }
}
function aimDrawMarks(x, y, R) {
  let kind = null; for (const q in AIM_COL) if (AIM_MARK[q].t > 0) kind = q; // in order of strength
  const K = AIM_MARK.kill, A = AIM;
  ctx.lineCap = 'round';
  if (K.t > 0) { // a kill: four wedges fly apart, thicker for several at once
    const f = clamp(K.t / AIM_LIFE.kill, 0, 1), r0 = 10 + (1 - f * f) * 9 + (K.big ? 4 : 0), r1 = r0 + 6 + 5 * f + Math.min(4, K.n), c = Math.SQRT1_2;
    ctx.beginPath(); for (let i = 0; i < 4; i++) { const u = i & 1 ? c : -c, v = i & 2 ? c : -c; ctx.moveTo(x + u * r0, y + v * r0); ctx.lineTo(x + u * r1, y + v * r1); }
    aimStroke('#ff4a34', 3 + Math.min(1.5, K.n * 0.3), Math.min(1, K.t / 0.12));
    if (K.big) { ctx.beginPath(); ctx.arc(x, y, r1 + 5, 0, TAU); aimStroke('#ff4a34', 1.8, 0.8 * f); }
  }
  if (kind) {
    const m = AIM_MARK[kind], k = 8 + Math.min(4, m.n * 0.6) + 5 * m.pop, i = 3.5 + 2 * m.pop;
    ctx.beginPath();
    if (kind === 'bounce') { ctx.arc(x, y, k, 0, TAU); ctx.moveTo(x - k, y); ctx.lineTo(x + k, y); }
    else if (kind === 'crit') { const q = k + 2; ctx.moveTo(x, y - q); ctx.lineTo(x + q, y); ctx.lineTo(x, y + q); ctx.lineTo(x - q, y); ctx.closePath(); }
    else {
      ctx.moveTo(x - k, y + k); ctx.lineTo(x - i, y + i); ctx.moveTo(x + i, y - i); ctx.lineTo(x + k, y - k);
      if (kind === 'hit') { ctx.moveTo(x - k, y - k); ctx.lineTo(x - i, y - i); ctx.moveTo(x + i, y + i); ctx.lineTo(x + k, y + k); }
    }
    aimStroke(K.t > 0.2 && kind !== 'bounce' ? '#ff8a6a' : AIM_COL[kind], 2 + 0.6 * m.pop, Math.min(1, m.t / 0.09));
  }
  ctx.lineCap = 'butt';
  if (A.tgT > 0 && A.tg) { // the heavy you are hitting: health, and what the last hits took in white
    const a = A.tg, r = R + 1, b = Math.PI * 0.68, span = Math.PI * 0.64, hp = clamp(a.hp / a.max, 0, 1), gh = clamp(A.tgHp / a.max, 0, 1);
    ctx.globalAlpha = Math.min(1, A.tgT / 0.25);
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.arc(x, y, r, b, b + span); ctx.stroke();
    ctx.lineWidth = 3.5;
    if (gh > hp) { ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, b + span * hp, b + span * gh); ctx.stroke(); }
    if (hp > 0) { ctx.strokeStyle = '#ff6b4a'; ctx.beginPath(); ctx.arc(x, y, r, b, b + span * hp); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

/* ---------- gamepad ---------- */
const AIM_PAD = { dead: 0.2, pull: 0.5, pad: 0.05, max: 0.24, far: 750, x: 0, y: 0 };
/* right stick -> where the reticle goes from the soldier, as a share of its full reach. False inside the dead zone (the aim stays).
   Slow-down: near an enemy the angle is squeezed toward him, so the same stick movement turns the reticle about half as fast there.
   It depends only on where the stick is: no lag, no jumps, and it never moves on its own while the stick is still and nothing moves. */
function aimPad(ax, ay) {
  const P = AIM_PAD, m = Math.hypot(ax, ay); if (m < P.dead) return false;
  let a = Math.atan2(ay, ax); const r = Math.min(1, m), p = G.player;
  if (SAVE.controls.assist !== false && !G.menu.ready && !p.dead) {
    const px = w2sx(p.x), py = w2sy(p.y, v25Z(p) + V25.AIM_Z); let u = 9, R = 0, lo = 9, hi = 9; // nearest enemy by angle, and the nearest on each side of the stick
    for (const e of G.aliens) {
      if (e.hp <= 0 || e.emerge > 0 || e.under || e.stalk && !stalkerSeen(e) || d2(e.x, e.y, p.x, p.y) > P.far * P.far) continue;
      const dx = w2sx(e.x) - px, dy = w2sy(e.y, v25Z(e) + V25.AIM_Z) - py, q = angDiff(a, Math.atan2(dy, dx)), n = Math.abs(q);
      if (q < 0) lo = Math.min(lo, n); else hi = Math.min(hi, n);
      if (n < Math.abs(u)) { u = q; R = Math.min(P.max, Math.atan2(e.r * SCALE, Math.max(1, Math.hypot(dx, dy))) + P.pad); }
    }
    if (lo < 9 && hi < 9) R = Math.min(R, (lo + hi) / 2); // between two enemies the pull fades out half way
    if (Math.abs(u) < R) a += u * P.pull * (1 - Math.abs(u) / R) ** 2;
  }
  P.x = Math.cos(a) * r; P.y = Math.sin(a) * r; return true;
}
