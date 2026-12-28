/* Director camera (2.5D only, docs/25d.md): framing on top of the follow camera and the zoom. With the switch off it is never called.
   It only moves G.cam.x/y/z and G.zoom, so aiming (screenToWorld), culling and overlays follow by themselves.
     dirZoom(target, dt)  from updateZoom, once per simulation step: takes the zoom the game wants, returns the framed one
     DIR.punch            fast pop multiplied straight onto SCALE (landing, blasts)
     dirFollow(k)         from camFollow (11-main): moves G.cam toward the soldier, the cursor lead and the framing offset
     dirBlast(x, y, r)    from explode()
   A shot is a box on the projected plane (x across, v down the screen, world units, relative to the soldier's feet) plus the zoom
   floor it may use to fit it. The soldier always stays in the picture. Offsets and zoom ride critically damped springs stepped in
   closed form, so the feel doesn't depend on the frame rate.
   Accessibility: blast lean, zoom pops and the landing punch scale with SAVE.acc.kick (0 = none, and the pod swoop is halved).
   Shake itself is still G.shake in draw(), scaled by SAVE.acc.shake. */
const DIR = {
  punch: 1, ox: 0, ov: 0, zoom: 1, // offset of the picture's centre (x, and v down the screen), zoom multiplier now in force
  s: { z: { x: 1, v: 0 }, p: { x: 0, v: 0 }, x: { x: 0, v: 0 }, v: { x: 0, v: 0 }, kx: { x: 0, v: 0 }, kv: { x: 0, v: 0 } },
  why: '', drop: false, w: null, box: { x0: 0, x1: 0, v0: 0, v1: 0 }, fr: { x: 0, y: 0, top: 0 }, st: { key: '', B: null, x0: 0, x1: 0, v0: 0, v1: 0 }, scanT: 0, big: null
};
const DIR_K = {
  dropZoom: 0.52, dropH: 520, dropW: 5, land: 2.6,         // pod: zoom while it is high, height the camera looks up to, spring, landing pop
  blastMin: 60, lean: 330, blastZoom: 1.1, far: 950,       // blasts: smallest radius, push (units/s), pop, reach
  boss: 0.38, lane: 0.66, hunt: 0.88, big: 0.86, heron: 0.72, // smallest zoom (1 = the normal camera) each shot may use
  w: 3.4, wBoss: 5.5, wPunch: 9, wKick: 6
};
function dirSpring(s, to, w, dt) { const x = s.x - to, e = Math.exp(-w * dt), q = s.v + w * x; s.x = to + (x + q * dt) * e; s.v = (s.v - w * q * dt) * e; }
function dirReset() { const S = DIR.s; for (const k in S) { S[k].x = k === 'z' ? 1 : 0; S[k].v = 0; } DIR.punch = DIR.zoom = 1; DIR.ox = DIR.ov = 0; DIR.why = ''; DIR.drop = false; DIR.big = null; DIR.scanT = 0; }
/* grow the shot by a ground point with something `top` high and `r` wide on it */
function dirSee(x, y, top, r) {
  const p = G.player, b = DIR.box, X = x - p.x, v = (y - p.y) * V25.KY - (groundZ(x, y) - groundZ(p.x, p.y)) * V25.KZ;
  b.x0 = Math.min(b.x0, X - r); b.x1 = Math.max(b.x1, X + r); b.v0 = Math.min(b.v0, v - top * V25.KZ - r * 0.4); b.v1 = Math.max(b.v1, v + r * V25.KY);
}
/* the boss alone, without the soldier: fills DIR.box (relative to the soldier's feet) and returns the zoom floor. 09c-boss-show frames its
   entrance and death with it. While the worm stands out of the ground the shot only grows, so its swaying never moves the camera and
   aiming stays steady; it starts afresh with each attack. */
function dirBossBox(B) {
  const b = DIR.box, p = G.player; b.x0 = b.v0 = 1e9; b.x1 = b.v1 = -1e9;
  const f = dirBoss(B); if (f >= 1 || B.kind !== 'worm' || !WORM_UP[B.state] || B.dead) { DIR.st.key = ''; return f; }
  const S = DIR.st, key = B.state + (B.n || 0), pv = p.y * V25.KY - groundZ(p.x, p.y) * V25.KZ;
  if (S.key !== key || S.B !== B) { S.key = key; S.B = B; S.x0 = S.v0 = 1e9; S.x1 = S.v1 = -1e9; }
  b.x0 = (S.x0 = Math.min(S.x0, b.x0 + p.x)) - p.x; b.x1 = (S.x1 = Math.max(S.x1, b.x1 + p.x)) - p.x;
  b.v0 = (S.v0 = Math.min(S.v0, b.v0 + pv)) - pv; b.v1 = (S.v1 = Math.max(S.v1, b.v1 + pv)) - pv; return f;
}
function dirLane(B, len, top, r) { dirSee(B.ex + B.ux * len, B.ey + B.uy * len, top, r); }
function dirBoss(B) {
  if (B.kind === 'worm') {
    const up = !!WORM_UP[B.state], F = DIR.fr, seen = up && d25Frame(B, F), st = B.state;
    if (seen) { dirSee(B.ex, B.ey, 0, 130); dirSee(F.x, F.y, F.top, 130); }
    if (B.dead) return seen ? DIR_K.boss : 1;
    if (st === 'arc') { if (!seen) { dirSee(B.ex, B.ey, 380, 110); dirLane(B, B.d.lane, 60, 60); } return DIR_K.boss; }
    if (st === 'rear') { if (!seen) dirSee(B.ex, B.ey, 2000, 130); return DIR_K.boss; }
    if (st === 'song') { dirSee(B.ex, B.ey, seen ? 0 : 2000, 340); return DIR_K.boss; } // and the ground its rings cross
    if (st === 'maw') { dirSee(B.ex, B.ey, seen ? 0 : 520, 280); return DIR_K.boss; } // the whole sink it pulls you into
    if (st === 'slam') { const f = clamp(B.fall || 0, 0, 1); if (!seen) dirSee(B.ex, B.ey, 2000 * Math.cos(f * Math.PI / 2) + 120, 130); dirLane(B, WORM_LIE, 60, 90); return DIR_K.boss; } // the lane it falls along, before it falls
    if (st === 'down') { dirSee(B.ex, B.ey, 60, 90); dirLane(B, WORM_LIE, 120, 90); return DIR_K.lane; }
    if (st === 'tell') { // where it is about to come up, before it does
      dirSee(B.ex, B.ey, 120, 110); if (B.mode === 'arc') { dirLane(B, B.d.lane, 60, 60); return DIR_K.lane; }
      if (B.mode === 'maw') { dirSee(B.ex, B.ey, 420, 280); return DIR_K.lane; }
      dirSee(B.ex, B.ey, 2000, 110); return DIR_K.boss;
    }
    dirSee(B.x, B.y, 60, 90); return DIR_K.hunt;
  }
  if (B.kind === 'foundry') return e25Shot(B); // 09b-escheat25
  dirSee(B.x, B.y, 260, 170); return DIR_K.lane;
}
/* what to frame this step: fills DIR.box, returns the zoom floor (1 = nothing to frame) and sets DIR.why */
function dirShot(dt) {
  const p = G.player, b = DIR.box, w = G.world; b.x0 = -60; b.x1 = 60; b.v0 = -70; b.v1 = 60; DIR.why = '';
  if (p.dead) return 1;
  let B = coloEngaged();
  if (!B) for (const c of G.colossi || []) if (c.dead && c.deadT < 2.6 && Math.hypot(c.x - p.x, c.y - p.y) < 1300) B = c; // watch it fall
  if (B) {
    DIR.why = 'boss';
    const f = dirBossBox(B); if (f >= 1) { b.x0 = -60; b.x1 = 60; b.v0 = -70; b.v1 = 60; return 1; }
    b.x0 = Math.min(b.x0, -60); b.x1 = Math.max(b.x1, 60); b.v0 = Math.min(b.v0, -70); b.v1 = Math.max(b.v1, 60); return f;
  }
  const m = G.miniBoss; // a mini-boss (04o) gets the headroom a titan gets
  if (m && !m.dead && m.awake !== false && Math.hypot(m.x - p.x, m.y - p.y) < 700) { DIR.why = 'boss'; dirSee(m.x, m.y, m.top || 220, 110); return DIR_K.big; }
  const h = G.shuttle; // the Heron on its way in: look up at it, then down with it
  if (h && w.extract && Math.hypot(w.extract.x - p.x, w.extract.y - p.y) < 700) { DIR.why = 'heron'; heronAt(h); dirSee(w.extract.x, w.extract.y, Math.min(620, FP.h + 60), 170); return DIR_K.heron; }
  if ((DIR.scanT -= dt) <= 0) { // a titan (or the Tithe's Assessor Prime) close by gets headroom
    DIR.scanT = 0.3; DIR.big = null; let bd = 560 * 560;
    for (const a of G.aliens) if ((a.type === 'titan' || a.big) && a.aggro && !a.colo) { const d = d2(a.x, a.y, p.x, p.y); if (d < bd) { bd = d; DIR.big = a; } }
  }
  if (DIR.big && DIR.big.hp > 0) { DIR.why = 'titan'; dirSee(DIR.big.x, DIR.big.y, 200, 90); return DIR_K.big; }
  return 1;
}
function dirZoom(target, dt) {
  const p = G.player, S = DIR.s;
  if (DIR.w !== G.world) { dirReset(); DIR.w = G.world; }
  if (G.state !== 'play' || !p) { if (G.state === 'menu') dirReset(); return target * DIR.zoom; }
  const kick = clamp(SAVE.acc.kick, 0, 1);
  let z = 1, ox = 0, ov = 0, w = DIR_K.w;
  if (p.dropT > 0 && !p.dead) { // the pod: up high with it, then down with it
    const soft = kick > 0 ? 1 : 0.5, f = clamp(p.dropT / 1.1, 0, 1), e = f * f * (3 - 2 * f);
    z = lerp(1, DIR_K.dropZoom / Math.min(1, target), e * soft); ov = -DIR_K.dropH * V25.KZ * e * soft; ox = -70 * e * soft; w = kick > 0 ? DIR_K.dropW : 3.5;
    if (!DIR.drop && G.intro) { S.z.x = z; S.x.x = ox; S.v.x = ov; G.cam.z = groundZ(p.x, p.y) - ov / V25.KZ; G.zoom = target * z; } // the mission opens up there
    DIR.drop = true; DIR.why = 'drop';
  } else {
    if (DIR.drop) { DIR.drop = false; if (!p.dead) S.p.v += DIR_K.land * kick; } // down: punch in, then settle
    const floor = dirShot(dt);
    if (floor < 1) {
      if (floor === DIR_K.boss) w = DIR_K.wBoss;
      const b = DIR.box, W = VW - 320, H = VH - (floor === DIR_K.boss ? 130 : 230), need = Math.min(W / (b.x1 - b.x0), H / (b.v1 - b.v0)) / BASE_SCALE; // room left by the HUD
      z = clamp(need / target, Math.min(1, floor / target), 1);
      const S1 = BASE_SCALE * target * z, hw = W / 2 / S1, hh = H / 2 / S1, up = 22 / S1; // up: the boss bar needs a little more room than the bottom
      ox = clamp((b.x0 + b.x1) / 2, 70 - hw, hw - 70); ov = clamp((b.v0 + b.v1) / 2 - up, 60 - hh, hh - 80); // a shot too big for the screen gives way to the soldier
    }
  }
  dirSpring(S.z, z, w, dt); dirSpring(S.x, ox, w, dt); dirSpring(S.v, ov, w, dt);
  dirSpring(S.p, 0, DIR_K.wPunch, dt); dirSpring(S.kx, 0, DIR_K.wKick, dt); dirSpring(S.kv, 0, DIR_K.wKick, dt);
  DIR.zoom = clamp(S.z.x, 0.3, 1.2); DIR.punch = clamp(1 + S.p.x, 0.8, 1.25); DIR.ox = S.x.x + S.kx.x; DIR.ov = S.v.x + S.kv.x;
  return target * DIR.zoom;
}
/* the follow camera: the soldier, an 18% lead toward the cursor (measured on screen, so the framing offset doesn't feed back into it)
   and the framing offset, taken up the screen as height so that sound and spawning still use the ground around the soldier */
function dirFollow(k) {
  const p = G.player, c = G.cam, mx = VW * 0.4 / SCALE, my = VH * 0.38 / SCALE; // the soldier never leaves this part of the screen, also while zoom and offset are still moving
  const lx = (mouse.sx - VW / 2) * 0.22 / SCALE, ly = (mouse.sy - VH / 2) * 0.22 / SCALE; // 0.22 = 0.18 / 0.82: what the top-down follow settles at
  const ox = clamp(lx + DIR.ox, -mx, mx), ov = clamp(ly + DIR.ov, -my, my) - ly;
  c.x = lerp(c.x, p.x + ox, k); c.y = lerp(c.y, p.y + ly / V25.KY, k); c.z = lerp(c.z || 0, groundZ(p.x, p.y) - ov / V25.KZ, k);
}
/* lean into a big blast and pop the zoom, by its size and distance */
function dirBlast(x, y, r) {
  const p = G.player, kick = clamp(SAVE.acc.kick, 0, 1); if (!(r >= DIR_K.blastMin) || G.state !== 'play' || !p || !kick) return;
  const dx = x - p.x, dy = (y - p.y) * V25.KY, d = Math.hypot(dx, dy), near = clamp(1.15 - d / DIR_K.far, 0, 1); if (!near) return;
  const s = clamp((r - 40) / 110, 0.2, 2.2) * near * kick, S = DIR.s;
  if (d > 8) { S.kx.v = clamp(S.kx.v + dx / d * DIR_K.lean * s, -900, 900); S.kv.v = clamp(S.kv.v + dy / d * DIR_K.lean * s, -900, 900); }
  S.p.v = clamp(S.p.v + (d < r * 1.6 ? -1 : 1) * DIR_K.blastZoom * s, -3, 3); // caught in it the camera flinches back, further off it punches in
}
