/* Director camera (2.5D only): cinematic framing layered on top of the normal follow camera and zoom.
   Active only while is25d() (01b-view25d.js); with the switch off every output stays at identity and nothing else changes.
   Outputs, read by the hooks:
     DIR.zoom   multiplier on updateZoom's target (slow framing: pod swoop, boss pull-back, extraction)        09-render updateZoom
     DIR.punch  multiplier applied straight to SCALE after the zoom lerp (fast pops: landing, blasts)           09-render updateZoom
     DIR.ox/oy  world-unit offset added to the camera follow target                                            11-main frame()
     DIR.tilt   extra pitch hint in radians for the base 2.5D camera (computed only; nothing reads it yet)
   Inputs: dirUpdate(dt) once per simulation step (from updateZoom), dirBlast(x, y, r) from explode().
   Every channel is a critically damped spring stepped in closed form, so it is frame-rate independent.
   Accessibility: blast lean, zoom punch and the landing pop scale with SAVE.acc.kick; the blast tilt jolt with SAVE.acc.shake.
   With kick 0 the pod swoop is gentler (smaller pull-out and offset, softer spring, no landing punch). */
const DIR = {
  zoom: 1, punch: 1, ox: 0, oy: 0, tilt: 0,
  s: { z: { x: 1, v: 0 }, p: { x: 0, v: 0 }, ox: { x: 0, v: 0 }, oy: { x: 0, v: 0 }, t: { x: 0, v: 0 } },
  drop: 0, wasDrop: false, boss: 0, why: '' // drop = how far through a pod drop (1 high, 0 landed); why = the framing in charge (debug, tests)
};
const DIR_K = {
  swoopOut: 0.6, swoopOff: 0.55, swoopTilt: 0.22, landPunch: 2.4, // pod: zoom multiplier while high, share of the pod's offset, pitch hint, landing pop (zoom units/s)
  blastMin: 60, lean: 400, leanNuke: 1.7, blastZoom: 1.1, blastTilt: 0.5, blastFar: 950, // blasts: min radius, lean impulse (units/s), orbital multiplier, zoom kick, tilt jolt
  bossFit: 0.62, bossMin: 0.56, bossShare: 0.42, bossMax: 520, bossTilt: -0.08, // boss: zoom floor and how far toward it the centre moves
  exZoom: 0.9, exShare: 0.22, exMax: 240, // extraction once the Heron is in
  wFrame: 4.2, wPunch: 9, wOff: 5, wTilt: 6 // spring stiffness (rad/s)
};
/* exact critically damped step toward `to` with angular frequency w */
function dirSpring(s, to, w, dt) {
  const x = s.x - to, e = Math.exp(-w * dt), q = s.v + w * x;
  s.x = to + (x + q * dt) * e; s.v = (s.v - w * q * dt) * e;
}
function dirReset() {
  const S = DIR.s;
  S.z.x = 1; S.p.x = S.ox.x = S.oy.x = S.t.x = 0; S.z.v = S.p.v = S.ox.v = S.oy.v = S.t.v = 0;
  DIR.zoom = DIR.punch = 1; DIR.ox = DIR.oy = DIR.tilt = 0; DIR.drop = 0; DIR.wasDrop = false; DIR.boss = 0; DIR.why = '';
}
function dirAcc(k) { const a = typeof SAVE !== 'undefined' && SAVE.acc; const v = a ? a[k] : 1; return v == null ? 1 : v; }
function dirBossAt(B) { // where the colossus is, for framing
  if (B.kind === 'worm') { // bursting: frame the whole lane it is about to cross; tunnelling: the mound
    if ((B.state === 'tell' || B.state === 'arc' || B.state === 'rear') && B.ex != null) { const L = B.d.lane * (B.state === 'rear' ? 0.36 : 0.5); return { x: B.ex + (B.ux || 0) * L, y: B.ey + (B.uy || 0) * L }; }
    return { x: B.x, y: B.y };
  }
  return { x: B.x, y: B.y };
}
function dirUpdate(dt) {
  if (!is25d()) { if (DIR.zoom !== 1 || DIR.punch !== 1 || DIR.ox || DIR.oy || DIR.tilt) dirReset(); return; }
  if (DIR.w !== G.world) { dirReset(); DIR.w = G.world; } // a new mission starts from identity
  const p = G.player, S = DIR.s, kick = dirAcc('kick');
  let zT = 1, oxT = 0, oyT = 0, tT = 0, wOff = DIR_K.wOff, why = '';
  if (G.state === 'play' && p && G.world) {
    // 1. pod swoop: mission drop and reinforcements; pods fall from the upper left (POD_TILT, POD_H in 08-fx)
    const dropping = p.dropT > 0 && !p.dead;
    if (dropping) {
      const f = clamp(p.dropT / 1.1, 0, 1), soft = kick > 0 ? 1 : 0.5, h = f * POD_H;
      zT = lerp(1, DIR_K.swoopOut, f * soft);
      oxT = -Math.sin(POD_TILT) * h * DIR_K.swoopOff * soft;
      oyT = -v25Lift(h) * DIR_K.swoopOff * soft;
      tT = DIR_K.swoopTilt * f * soft;
      wOff = kick > 0 ? 7 : 4; // follow the pod tightly, gentler without camera kick
      DIR.drop = f; why = 'drop';
    } else if (DIR.wasDrop) { // landed: punch in, then the springs settle
      if (kick > 0) { S.p.v += DIR_K.landPunch * kick; S.t.v -= 0.6 * kick; }
      DIR.drop = 0;
    }
    DIR.wasDrop = dropping;
    if (!dropping) {
      // 3. pull back for an engaged boss: both the soldier and the colossus in frame
      const B = typeof coloEngaged === 'function' ? coloEngaged() : null;
      if (B && !p.dead) {
        const b = dirBossAt(B), dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
        const share = Math.min(DIR_K.bossShare * d, DIR_K.bossMax);
        oxT = dx / d * share; oyT = dy / d * share;
        const base = Math.max(0.3, (G.zoom || 1) / Math.max(0.3, DIR.zoom)), need = Math.min(VW, VH) / 2 / (d - share + 170 + (B.d && B.d.r || 40)); // scale that keeps the far side in view
        zT = clamp(need / (BASE_SCALE * base), DIR_K.bossMin, DIR_K.bossFit);
        tT = DIR_K.bossTilt; why = 'boss'; DIR.boss = 1;
      } else DIR.boss = 0;
      // and a little during extraction once the Heron is in
      if (!B && G.shuttle && G.shuttle.state !== 'leave' && G.world.extract) {
        const e = G.world.extract, dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, share = Math.min(DIR_K.exShare * d, DIR_K.exMax);
        zT = DIR_K.exZoom; oxT = dx / d * share; oyT = dy / d * share; why = 'extract';
      }
    }
  }
  DIR.why = why;
  dirSpring(S.z, zT, DIR_K.wFrame, dt);
  dirSpring(S.p, 0, DIR_K.wPunch, dt);
  dirSpring(S.ox, oxT * 0.82, wOff, dt); // ×0.82: the follow camera aims 18% toward the cursor, which scales a constant offset by 1/0.82
  dirSpring(S.oy, oyT * 0.82, wOff, dt);
  dirSpring(S.t, tT, DIR_K.wTilt, dt);
  DIR.zoom = clamp(S.z.x, 0.4, 1.5);
  DIR.punch = clamp(1 + S.p.x, 0.75, 1.3);
  DIR.ox = S.ox.x; DIR.oy = S.oy.x;
  DIR.tilt = clamp(S.t.x, -0.4, 0.4);
}
/* 2. lean into big blasts: a push of the offset toward the blast, a zoom kick and a pitch jolt, by size and distance */
function dirBlast(x, y, r) {
  if (!is25d() || !(r >= DIR_K.blastMin) || G.state !== 'play') return;
  const p = G.player; if (!p) return;
  const kick = dirAcc('kick'), shake = dirAcc('shake');
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
  const near = clamp(1.15 - d / DIR_K.blastFar, 0, 1); if (near <= 0) return;
  const orbital = r >= 150 || G.blastSrc === 'Tactical Nuke' || G.blastSrc === 'your Tactical Nuke';
  const size = clamp((r - 40) / 110, 0.2, 1.6) * (orbital ? DIR_K.leanNuke : 1), s = size * near, S = DIR.s;
  if (kick > 0) {
    if (d > 8) { S.ox.v += dx / d * DIR_K.lean * s * kick; S.oy.v += dy / d * DIR_K.lean * s * kick; }
    S.p.v += (d < r * 1.6 ? -1 : 1) * DIR_K.blastZoom * s * kick; // caught in it: the camera flinches back; further off: a punch in
    S.ox.v = clamp(S.ox.v, -1400, 1400); S.oy.v = clamp(S.oy.v, -1400, 1400); S.p.v = clamp(S.p.v, -4, 4);
  }
  if (shake > 0) S.t.v = clamp(S.t.v + DIR_K.blastTilt * s * shake * (Math.random() < 0.5 ? -1 : 1), -3, 3);
}
