'use strict';
/* Gear pack: vehicles (rules and top-down drawing). See docs/gear-kit.md.
   Kite Skiff (skiff): a rover with its own K (05c-rover.js): p.car, E, codes, death, wreck blast, pads and maps all come from the rover code.
   Hearthguard (bulwarkmech): a walker with its own K (05b-walker.js): p.mech, legs, doom, blast damage as the Oathkeeper.
   Vehicle options: VEH_OPT, the pick is SAVE.vopt[vehicle] = option id; vehPick() gives the K a landing pod spawns.
   2.5D drawing is in 07p-machines25.js, menus in 13-vehicles.js, models in tools/bake/p25/g-vehicles.js. */

/* ---------- vehicle options ---------- */
const VEH_ROTARY = Object.assign({}, WALKER, { // same total damage as the cannon belt, faster but only medium armour and a spin-up
  opt: 'vo_rotary', ammo: 600, rate: 0.05, dmg: 20, pen: 2, spin: 0.6, spread: 0.055, range: 600, lowN: 60, sound: 'rovergun',
  online: 'Oathkeeper online. Hold LMB to spin up. RMB: rockets. E: climb out', feedMsg: 'Feed damaged · slower rotary gun',
  tick(wk) { const s = wk.spin || 0; if (s > 0 && !(wk.spin0 > 0)) AU.play('spinup', 0, wk.x, wk.y); wk.spin0 = s; wk.brl = (wk.brl || 0) + s * 0.55; },
  top: vehTopRotary, paint: 'v-rotary',
});
const VEH_GL = { rate: 0.6, speed: 640, range: 560, blast: { r: 58, dmg: 120 }, min: 90, heat: 0.15, cool: 0.32, ff: 0.6 };
const VEH_LAUNCH = Object.assign({}, ROVER, { opt: 'vo_launcher', fire: vehLauncher, topGun: vehTopLauncher });
const VEH_OPT = { // the first one of each is what the vehicle has always had
  walker: [{ id: '', name: 'Autocannon', K: WALKER, tip: 'Heavy rounds, pierces heavy armour. 300 rounds.' }, { id: 'vo_rotary', name: 'Rotary gun', K: VEH_ROTARY, tip: 'Faster, after a short spin-up. Medium armour only. 600 rounds.' }],
  rover: [{ id: '', name: 'Machine gun', K: ROVER, tip: 'Steady fire at one target. Overheats.' }, { id: 'vo_launcher', name: 'Grenade launcher', K: VEH_LAUNCH, tip: 'Blasts at the crosshair. Seals holes. Slow, and it can hurt you.' }],
};
Object.assign(UNLOCK_COST, { vo_rotary: { c: 8, r: 1 }, vo_launcher: { c: 8, r: 1 } });
function vehOpt(kind) { const L = VEH_OPT[kind], id = (SAVE.vopt || {})[kind]; return L && (L.find(o => o.id && o.id === id && isUnlocked(id)) || L[0]); }
function vehPick(kind, base) { const o = vehOpt(kind); return o ? o.K : base; }

/* roof grenade launcher: bursts round the crosshair, shares the roof gun's heat bar */
function vehLauncher(p, c, dt) {
  const g = VEH_GL;
  c.fireT -= dt; c.rec = Math.max(0, c.rec - dt * 5);
  if (c.hot > 0) { vehHot(c, dt); return; }
  if (!(mouse.down && !mouse.consumed) || G.menu.ready || G.menu.open || G.termPanel) { if (c.fireT < 0) c.heat = Math.max(0, c.heat - g.cool * dt); return; }
  if (c.fireT > 0) return;
  c.fireT = g.rate; c.rec = 1; c.heat += g.heat;
  const ca = Math.cos(c.gunA), sa = Math.sin(c.gunA), bx = c.x - Math.cos(c.a) * 11, by = c.y - Math.sin(c.a) * 11, mx = bx + ca * 28, my = by + sa * 28;
  const t = aimPoint(g.range), a = (d2(t.x, t.y, bx, by) < 70 * 70 ? c.gunA : Math.atan2(t.y - my, t.x - mx)) + rand(-0.03, 0.03);
  const b = fireBullet(mx, my, a, g.speed, 0, 0, g.range / g.speed, g.blast, '#ffb347');
  if (b) { b.pen = 3; b.impact = 60; b.ipen = 3; b.ff = g.ff; b.src = 'your own roof launcher'; armAt(b, mx, my, g.min, g.range); }
  G.shots++;
  muzzleFx(mx, my, a, true, null, 'b'); addLight(mx, my, 170, '255,190,110', 0.07, V25.on ? 0.4 : 1.1);
  for (let i = 0; i < 3; i++) { const q = part(mx, my, ca * rand(30, 90) + rand(-20, 20), sa * rand(30, 90) + rand(-20, 20), 0.6, 6, 'rgba(200,200,200,.4)', 0.9, 12); q.kind = 3; q.gy += v25Lift(50); }
  gunMount(a, 2, 2.5);
  AU.play('gl'); recordNoise(500 * (hasModule('scramblers', 3) ? 0.7 : 1), c);
  if (c.heat >= 1) vehOverheat(c);
}
function vehHot(c, dt) { // locked until cool, like the roof gun
  c.hot -= dt; c.heat = Math.max(0, c.hot / ROVER.gun.lock);
  if (Math.random() < dt * 20) { const q = part(c.x, c.y, rand(-15, 15), -rand(20, 50), 0.8, 5, 'rgba(230,230,230,.35)', 0.95, 10); q.kind = 3; }
}
function vehOverheat(c) { c.heat = 1; c.hot = ROVER.gun.lock; msg('Gun overheated', '#ff9a3a'); AU.play('roverhot', 0, c.x, c.y); }

/* ---------- Kite Skiff ---------- */
const SKIFF = Object.assign({}, ROVER, {
  id: 'skiff', hp: 220, r: 12, half: 12, maxSpd: 540, accel: 620, drag: 150, turn: 4.8, grip: 2.4, slide: 2.4,
  boost: { spd: 760, accel: 1150, t: 1.3, fill: 4.5, min: 0.25 }, // seconds of boost, seconds to refill, charge needed to start again
  gun: { rate: 0.075, dmg: 17, pen: 2, speed: 1150, range: 560, heat: 4.5, cool: 0.5, bend: 0.12 }, // twin guns: straight ahead, a slight pull to the crosshair
  crash: 110, blast: { r: 62, dmg: 110 }, expose: 0.4, ram: 190, ramMul: 0.7, ramSelf: 14, over: 32, throwAt: 300,
  fixed: true, hover: true, vol: 0.55, pitch: 0.55, noise: 0.5, sil: 'skiff', shift: 'BOOST',
  label: 'KITE SKIFF', name: 'Skiff', go: 'Kite Skiff: WASD ride, LMB fires ahead, Shift boost, E off',
  step: skiffStep, fire: skiffFire, trail: skiffTrail, draw: skiffDraw, lights: skiffLights, hud: skiffHud,
  idle(c, dt) { skiffRest(c, dt); },
});
/* pure, like roverStep: turns the nose to the stick, thrust along the nose, loose sideways grip so it slides through turns; Shift boosts */
function skiffStep(c, mx, my, shift, dt) {
  const K = SKIFF, B = K.boost, len = Math.min(1, Math.hypot(mx, my));
  let align = 1;
  if (c.bst == null) c.bst = 1;
  if (!shift) c.bstLock = false;
  c.boosting = shift && !c.bstLock && len > 0.1 && c.bst > (c.boosting ? 0 : B.min);
  if (c.boosting) { c.bst = Math.max(0, c.bst - dt / B.t); if (c.bst <= 0) { c.boosting = false; c.bstLock = true; } } else c.bst = Math.min(1, c.bst + dt / B.fill);
  if (len > 0.1) {
    const d = angDiff(c.a, Math.atan2(my, mx)); align = clamp(1 - Math.abs(d) / 2.4, 0.25, 1);
    c.a += clamp(d, -K.turn * dt, K.turn * dt) * (c.boosting ? 0.6 : 1);
    c.steer = lerp(c.steer, clamp(d, -0.5, 0.5), 1 - Math.exp(-dt * 9));
  } else c.steer = lerp(c.steer, 0, 1 - Math.exp(-dt * 6));
  const ca = Math.cos(c.a), sa = Math.sin(c.a), top = (c.boosting ? B.spd : K.maxSpd) * len * align;
  let vf = c.vx * ca + c.vy * sa, vr = -c.vx * sa + c.vy * ca;
  if (len > 0.1 && vf <= top) vf = Math.min(top, vf + (c.boosting ? B.accel : K.accel) * len * dt * (1 - 0.4 * Math.max(0, vf) / K.maxSpd)); else vf = vf > top ? Math.max(top, vf - K.drag * (vf > K.maxSpd ? 3 : len > 0.1 ? 2.2 : 1) * dt) : Math.min(0, vf + K.drag * dt);
  vr *= Math.exp(-K.grip * dt);
  c.vx = ca * vf - sa * vr; c.vy = sa * vf + ca * vr; c.thr = len; c.slip = Math.abs(vr);
}
function skiffRest(c, dt) { c.boosting = false; c.bst = Math.min(1, (c.bst == null ? 1 : c.bst) + dt / SKIFF.boost.fill); c.steer *= Math.exp(-dt * 6); }
function skiffLean(c) { return c.steer < -0.16 ? 0 : c.steer > 0.16 ? 2 : 1; } // baked bank: left, level, right
function skiffZ(c) { return (c.driver ? 3 : 0) + Math.sin(G.t * 4.2 + c.x * 0.001) * (c.driver ? 1.3 : 0.5) + (c.lift || 0) * 0.7; } // height over its resting pose
function skiffFire(p, c, dt) {
  const g = SKIFF.gun;
  c.fireT -= dt; c.rec = Math.max(0, c.rec - dt * 12);
  if (c.boosting && !c.boost0) { AU.play('jump', 0, c.x, c.y); feelShake(2); } c.boost0 = c.boosting;
  if (c.hot > 0) { vehHot(c, dt); return; }
  if (!(mouse.down && !mouse.consumed) || G.menu.ready || G.menu.open || G.termPanel) { if (c.fireT < -0.25) c.heat = Math.max(0, c.heat - g.cool * dt); return; }
  if (c.fireT > 0) return;
  c.fireT = g.rate; c.rec = 1; c.heat += g.rate / g.heat; c.side = c.side === 1 ? -1 : 1;
  const ca = Math.cos(c.a), sa = Math.sin(c.a), mx = c.x + ca * 38 - sa * c.side * 6.6, my = c.y + sa * 38 + ca * c.side * 6.6, t = aimPoint(g.range);
  const want = d2(t.x, t.y, c.x, c.y) < 80 * 80 ? 0 : angDiff(c.a, Math.atan2(t.y - my, t.x - mx)), a = c.a + (Math.abs(want) < 0.5 ? clamp(want, -g.bend, g.bend) : 0) + rand(-0.02, 0.02);
  const b = fireBullet(mx, my, a, g.speed, g.dmg, 0, g.range / g.speed, null, '#ffe27a');
  if (b) { b.pen = g.pen; b.pb = 34; b.vx += c.vx * 0.3; b.vy += c.vy * 0.3; }
  G.shots++;
  muzzleFx(mx, my, a, false, null, 'b'); addLight(mx, my, 130, '255,210,120', 0.05, V25.on ? 0.4 : 1);
  gunMount(a, 0.5, 0.8); G.bloom = Math.min(8, G.bloom + 0.4);
  AU.play('sentry', 0, mx, my); recordNoise(400 * (hasModule('scramblers', 3) ? 0.7 : 1), c);
  if (c.heat >= 1) vehOverheat(c);
}
function skiffTrail(c, dt, sp) { // blown dust, snow or spray under the ducts; a hot wash behind while boosting
  if (sp < 40) return;
  c.smokeT -= dt; if (c.smokeT > 0) return;
  c.smokeT = c.boosting ? 0.022 : 0.05;
  const ca = Math.cos(c.a), sa = Math.sin(c.a), s = Math.random() < 0.5 ? -1 : 1, wet = TERR.here && TERR.here.k === 'water';
  const q = part(c.x - ca * 20 - sa * s * 17, c.y - sa * 20 + ca * s * 17, -c.vx * 0.12 - sa * s * 40 + rand(-15, 15), -c.vy * 0.12 + ca * s * 40 + rand(-15, 15), wet ? 0.45 : 0.7, wet ? 5 : 6, wet ? 'rgba(190,220,235,.4)' : G.world.pal.deco === 'frost' ? 'rgba(220,230,240,.32)' : 'rgba(150,128,100,.28)', 0.93, 18); q.kind = 3;
  if (c.boosting) part(c.x - ca * 34, c.y - sa * 34, c.vx * 0.3 - ca * 160 + rand(-30, 30), c.vy * 0.3 - sa * 160 + rand(-30, 30), 0.22, 4, Math.random() < 0.5 ? '#9fe8ff' : '#e8fbff', 0.9);
}
function skiffHud(c) {
  const b = c.bst == null ? 1 : c.bst;
  if (!(c.hot > 0)) HUD.set('magPips', 'html', pnNote('GUN ' + Math.round(c.heat * 100) + '%', c.heat > 0.7 ? 'o' : '') + (c.bstLock || b < SKIFF.boost.min && !c.boosting ? pnNote('BOOST LOW', 'r') : pnNote('BOOST ' + Math.round(b * 100) + '%', 'c')));
  HUD.set('shFill', 'width', (b * 100).toFixed(1) + '%');
}
function skiffLights(c, L, E, lg) {
  const ca = Math.cos(c.a), sa = Math.sin(c.a), z = V25.on ? skiffZ(c) : 0, at = (o, y, h) => [c.x + ca * o - sa * y, c.y + sa * o + ca * y + mc25Up(c.x, c.y, h + z)];
  if (!c.driver) { L(c.x, c.y, 70, '120,200,255', 0.2); return; }
  if (lg && FX.cone) { lg.save(); lg.translate(c.x + ca * 32, c.y + sa * 32); lg.rotate(c.a); lg.globalAlpha = 0.6; lg.drawImage(FX.cone, 0, -120, 330, 240); lg.restore(); }
  E(...at(33, 0, 18), 11, '255,245,210', 0.9); E(...at(-34, 0, 15.5), c.boosting ? 22 : 8, c.boosting ? '140,225,255' : '255,60,40', c.boosting ? 1 : 0.7);
  if (c.boosting) L(c.x - ca * 40, c.y - sa * 40, 110, '120,210,255', 0.6);
}
/* top-down art: four ducts under an orange kite-shaped cowl, twin guns in the nose, the rider astride */
function vehTopUse(id) { return !V25.on && (id === 'vo_rotary' ? vehOpt('walker').id === id : id === 'vo_launcher' ? vehOpt('rover').id === id : (SAVE.loadout || []).includes(id)); } // top-down sheets a mission needs (07j)
function skiffDraw(c) {
  const t = G.t, p = G.player, dep = c.deploy > 0 ? 1 - c.deploy : 1, k = (0.8 + 0.2 * dep) * 1.12, flash = c.hitT > 0 ? c.hitT / 0.12 : 0, low = c.hp < c.maxHp * 0.3, z = skiffZ(c), ca = Math.cos(c.a), sa = Math.sin(c.a), lx = LIGHT_X * ca + LIGHT_Y * sa, ly = LIGHT_Y * ca - LIGHT_X * sa;
  if (c.driver) { ctx.strokeStyle = 'rgba(255,210,60,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(c.x, c.y + 3, 42, 36, 0, 0, TAU); ctx.stroke(); }
  const sh = 5 + z * 0.9, body = () => { ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(27, -6); ctx.lineTo(8, -8); ctx.lineTo(-10, -10); ctx.lineTo(-32, -4); ctx.lineTo(-29, 0); ctx.lineTo(-32, 4); ctx.lineTo(-10, 10); ctx.lineTo(8, 8); ctx.lineTo(27, 6); ctx.closePath(); };
  const D = [[17, -16.5, 9.5], [17, 16.5, 9.5], [-18, -18.5, 10], [-18, 18.5, 10]];
  const art = pvOk('v-skiff', 'v-rider'), ks = 0.8 + 0.2 * dep, bank = c.steer * 4, X = c.x - sa * bank, Y = c.y + ca * bank;
  if (art) { // baked (tools/bake/p25/g-vehicles.js, top=1): shadow, bike, spinning blades, rider
    pvFlash('v-skiff', c.x + sh * 0.7, c.y + sh, c.a, 0, 0, ks, '#000', 0.4); pvRot(ctx, 'v-skiff', X, Y, c.a, 0, 0, ks); if (flash > 0) pvFlash('v-skiff', X, Y, c.a, 0, 0, ks, '#fff', 0.45 * flash); if (low) pvFlash('v-skiff', X, Y, c.a, 0, 0, ks, '#000', 0.3);
    if (c.driver) { ctx.strokeStyle = 'rgba(190,210,225,.22)'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 4; i++) { const [x, y, r] = D[i], qx = X + (x * ca - y * sa) * ks, qy = Y + (x * sa + y * ca) * ks, an = t * 29 * (i & 1 ? 1 : -1) + i; for (let j = 0; j < 2; j++) { const q = an + j * Math.PI; ctx.moveTo(qx + Math.cos(q) * r * 0.6, qy + Math.sin(q) * r * 0.6); ctx.arc(qx, qy, r * 0.6, q, q + 1.1); } } ctx.stroke();
      pvRot(ctx, 'v-rider', X, Y, c.a, 0, 0, ks); }
    if (c.boosting) pvMuzzle(X - ca * 34, Y - sa * 34, c.a + Math.PI, 0.9, 22, 3); if (c.rec > 0.5) pvMuzzle(X + ca * 38 - sa * (c.side || 1) * 6.6, Y + sa * 38 + ca * (c.side || 1) * 6.6, c.a, c.rec, 10, 2.2);
  } else {
  ctx.save(); ctx.translate(c.x + sh * 0.7, c.y + sh); ctx.rotate(c.a); ctx.scale(k, k); ctx.fillStyle = 'rgba(0,0,0,.34)'; body(); ctx.fill(); for (const [x, y, r] of D) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); } ctx.restore();
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(k, k * (1 - Math.abs(c.steer) * 0.16)); ctx.translate(0, c.steer * 3); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b2f35'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(17, -14); ctx.lineTo(17, 14); ctx.moveTo(-18, -16); ctx.lineTo(-18, 16); ctx.stroke(); // outriggers
  for (let i = 0; i < 4; i++) { const [x, y, r] = D[i]; // ducts: ring, dark throat, spinning blades
    ctx.fillStyle = '#0f1114'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    const an = t * (c.driver ? 31 : 2) * (i & 1 ? 1 : -1) + i; ctx.strokeStyle = c.driver ? 'rgba(170,190,205,.4)' : 'rgba(150,165,178,.75)'; ctx.lineWidth = 2; ctx.beginPath(); for (let j = 0; j < 3; j++) { const b = an + j * TAU / 3; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(b) * (r - 2), y + Math.sin(b) * (r - 2)); } ctx.stroke();
    ctx.strokeStyle = '#4b525b'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(x, y, r - 0.6, 0, TAU); ctx.stroke(); const la = Math.atan2(ly, lx); ctx.strokeStyle = 'rgba(225,235,242,.6)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(x, y, r, la - 0.9, la + 0.9); ctx.stroke(); }
  ctx.fillStyle = '#16191d'; for (const y of [-6.6, 6.6]) { ctx.fillRect(18, y - 1.4, 19 - c.rec * (y > 0 === (c.side === 1) ? 2.5 : 0), 2.8); } // guns
  { const g = ctx.createLinearGradient(lx * 16, ly * 10, -lx * 16, -ly * 10); g.addColorStop(0, low ? '#8a6248' : '#ff9d52'); g.addColorStop(0.5, low ? '#5e4234' : '#d9682a'); g.addColorStop(1, low ? '#33251e' : '#8c3c16'); ctx.fillStyle = g; } body(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,190,.35)'; ctx.lineWidth = 1; ctx.stroke();
  if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + 0.5 * flash + ')'; ctx.fill(); }
  ctx.fillStyle = '#f1ece0'; ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(14, -4.4); ctx.lineTo(17, 0); ctx.lineTo(14, 4.4); ctx.closePath(); ctx.fill(); // pale chevron
  ctx.fillStyle = '#1c1f24'; ctx.beginPath(); ctx.roundRect(-20, -4, 22, 8, 3.5); ctx.fill(); // seat
  ctx.strokeStyle = '#22262b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(8, 0); ctx.lineTo(6, 8); ctx.stroke(); // bars
  if (c.driver) { const ac = armourTrim() || armour().col;
    ctx.strokeStyle = '#2b2f36'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(5, -7.5); ctx.moveTo(-5, 6); ctx.lineTo(5, 7.5); ctx.stroke();
    ctx.fillStyle = '#343a42'; ctx.beginPath(); ctx.ellipse(-6, 0, 5.4, 7.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = ac; ctx.beginPath(); ctx.ellipse(-5, -7, 3, 2.2, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-5, 7, 3, 2.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#525963'; ctx.beginPath(); ctx.arc(-2, 0, 4.1, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(140,240,255,.95)'; ctx.fillRect(0.6, -2.4, 1.3, 4.8); }
  ctx.fillStyle = c.driver ? '#fff6d0' : '#8a8670'; ctx.fillRect(30, -1.6, 3, 3.2);
  if (c.boosting) { const go = ctx.globalCompositeOperation, f = 16 + Math.random() * 12; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(110,210,255,.65)'; ctx.beginPath(); ctx.moveTo(-30, -4); ctx.lineTo(-31 - f, 0); ctx.lineTo(-30, 4); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go; }
  if (c.rec > 0.5) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,215,120,.9)'; ctx.beginPath(); ctx.moveTo(37, c.side * 6.6 - 2); ctx.lineTo(45 + Math.random() * 6, c.side * 6.6); ctx.lineTo(37, c.side * 6.6 + 2); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go; }
  ctx.restore();
  }
  if (c.driver) skiffSight(c, 0);
  else if (c.deploy <= 0 && !p.dead && d2(p.x, p.y, c.x, c.y) < 220 * 220) { bar(c.x, c.y - 42, 36, c.hp / c.maxHp, low ? '#ff5a3c' : '#4fc3ff'); mc25Label(SKIFF.label + (c.near ? ' ' + usePrompt() + ' RIDE' : ''), c.x, c.y - 48); }
}
/* a short faint line straight ahead: the guns only point where the nose does. dy = screen lift of the muzzles in world units */
function skiffSight(c, dy) {
  const ca = Math.cos(c.a), sa = Math.sin(c.a), x = c.x + ca * 44, y = c.y + sa * 44 + dy, X = c.x + ca * 330, Y = c.y + sa * 330 + dy * 0.7, g = ctx.createLinearGradient(x, y, X, Y);
  g.addColorStop(0, 'rgba(255,90,50,.5)'); g.addColorStop(1, 'rgba(255,90,50,0)'); ctx.strokeStyle = g; ctx.lineWidth = 1.6 / SCALE; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X, Y); ctx.stroke();
}

/* ---------- Hearthguard Walker ---------- */
const HEARTH = Object.assign({}, WALKER, {
  id: 'bulwarkmech', hp: 1200, speed: 88, torsoTurn: 5, legTurn: 5, ammo: 1200, rockets: 0, // fuel: 0.035 s a puff, about 42 s of fire
  rate: 0.035, dmg: 12, range: 330,
  sh: { hp: 700, up: 0.22, arc: 1.05, delay: 4, regen: 90, broke: 8, slow: 0.6 },
  shove: { r: 96, arc: 0.9, dmg: 60, cd: 1.5, small: 1.2, heavy: 0.4 },
  label: 'HEARTHGUARD', online: 'Hearthguard online. LMB: flames. Hold RMB: shield, LMB then shoves. E: climb out',
  feedMsg: 'Fuel line damaged · weaker flame', guns: hearthGuns, block: hearthBlock, tick: hearthTick, top: vehTopHearth, paint: 'v-hearth', hud: hearthHud,
  mul(wk) { return 1 - (1 - HEARTH.sh.slow) * (wk.sh || 0); },
});
function hearthShield(wk) { return (wk.sh || 0) > 0.7 && wk.shHp > 0; }
function hearthTick(wk, dt) {
  const S = HEARTH.sh; if (wk.shHp == null) { wk.shHp = S.hp; wk.shT = wk.shOut = wk.shHit = wk.shvT = 0; wk.sh = 0; }
  wk.shHit = Math.max(0, wk.shHit - dt); wk.shvT = Math.max(0, wk.shvT - dt); wk.shT = Math.max(0, wk.shT - dt);
  if (wk.shOut > 0) { wk.shOut -= dt; if (wk.shOut <= 0) { wk.shHp = S.hp * 0.5; if (wk.pilot) { msg('Shield back up', '#4fc3ff'); AU.play('ready'); } } }
  else if (wk.shT <= 0) wk.shHp = Math.min(S.hp, wk.shHp + S.regen * dt);
  const want = wk.pilot && wk.wantSh && wk.shOut <= 0 && !wk.doom;
  if (want && wk.sh === 0) AU.play('servo', 2, wk.x, wk.y);
  wk.sh = clamp(wk.sh + (want ? dt : -dt) / S.up, 0, 1); wk.wantSh = false;
}
/* hits from the front land on the raised plate; returns what gets through */
function hearthBlock(wk, dmg, quiet, sx, sy) {
  if (!hearthShield(wk) || sx == null || /^your/.test(G.hitBy || '')) return dmg;
  const a = Math.atan2(sy - wk.y, sx - wk.x); if (Math.abs(angDiff(wk.torsoA, a)) > HEARTH.sh.arc) return dmg;
  const ab = Math.min(wk.shHp, dmg); wk.shHp -= ab; wk.shT = HEARTH.sh.delay; wk.shHit = 0.15;
  if (!quiet) { const x = wk.x + Math.cos(a) * 46, y = wk.y + Math.sin(a) * 46; for (let i = 0; i < 5; i++) part(x, y, Math.cos(a + rand(-1, 1)) * rand(80, 200), Math.sin(a + rand(-1, 1)) * rand(80, 200), 0.25, 2, '#fff2b0', 0.85); AU.play('pavise', 0, x, y); feelShake(2); }
  if (wk.shHp <= 0) { wk.shHp = 0; wk.shOut = HEARTH.sh.broke; msg('Shield buckled! Back in ' + HEARTH.sh.broke + ' s', '#ff9a3a'); AU.play('pavbreak', 0, wk.x, wk.y); }
  return dmg - ab;
}
function hearthGuns(p, wk, dt) {
  const K = HEARTH, busy = G.menu.ready || G.menu.open || G.termPanel, ca = Math.cos(wk.torsoA), sa = Math.sin(wk.torsoA), trig = mouse.down && !mouse.consumed && !busy;
  wk.fireT -= dt; wk.recC = Math.max(0, wk.recC - dt * 9); wk.recR = Math.max(0, wk.recR - dt * 5);
  wk.wantSh = (mouse.rdown || keys.KeyF) && !busy;
  if (wk.wantSh && wk.shOut > 0 && !(wk.dryT > G.t)) { wk.dryT = G.t + 1.2; msg('Shield out · ' + Math.ceil(wk.shOut) + ' s', '#ffb351'); AU.play('empty'); }
  wk.firing = false;
  if (wk.sh > 0.15) { if (trig && hearthShield(wk) && wk.shvT <= 0) hearthShove(wk); return; }
  if (!trig) return;
  if (wk.ammo <= 0) { if (wk.fireT <= 0) { AU.play('empty'); wk.fireT = 0.4; } return; }
  wk.firing = true; wk.recC = Math.max(wk.recC, 0.45);
  const mx = wk.x + ca * 52 + sa * 28, my = wk.y + sa * 52 - ca * 28, t = aimPoint(K.range), base = wk.torsoA + clamp(angDiff(wk.torsoA, Math.atan2(t.y - my, t.x - mx)), -0.38, 0.38);
  AU.loop('flame', 1.1, mx, my); recordNoise(260, wk);
  wk.fireT = Math.max(wk.fireT, -dt);
  while (wk.fireT <= 0 && wk.ammo > 0) {
    wk.ammo--; wk.fireT += K.rate * (wk.feedHit ? 1.25 : 1); if (wk.ammo === 180) msg('Fuel low', '#ffb351');
    const b = fireBullet(mx, my, base + rand(-0.11, 0.11), 430 * rand(0.8, 1.1), K.dmg, 0, K.range / 430, null, '#ff9a3a');
    if (b) { b.flame = true; b.pen = null; b.pb = 40; }
  }
  addLight(mx, my, 130, '255,140,60', 0.08, 1); part(mx, my, ca * 60, sa * 60, 0.06, 8, '#ffd27a', 0.8).gy += v25Lift(80); // at the nozzle, not at its feet
  feelShake(0.6);
}
const HEARTH_HITS = [];
function hearthShove(wk) {
  const S = HEARTH.shove; wk.shvT = S.cd; wk.recR = 1; HEARTH_HITS.length = 0;
  queryAliens(wk.x, wk.y, S.r + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]], dx = a.x - wk.x, dy = a.y - wk.y;
    if (a.hp > 0 && a.emerge <= 0 && !a.under && !(a.h > 30) && dx * dx + dy * dy < (S.r + a.r) ** 2 && Math.abs(angDiff(wk.torsoA, Math.atan2(dy, dx))) < S.arc) HEARTH_HITS.push(a); }
  const ca = Math.cos(wk.torsoA), sa = Math.sin(wk.torsoA);
  for (const a of HEARTH_HITS) {
    const dx = a.x - wk.x, dy = a.y - wk.y, l = Math.hypot(dx, dy) || 1, big = a.colo || a.type === 'titan' || a.big || a.alpha, small = roverSmall(a);
    damageAlien(a, S.dmg, dx / l * 260, dy / l * 260, false, 3); if (a.hp <= 0 || big) continue;
    const push = small ? 46 : 16; a.x += dx / l * push; a.y += dy / l * push; pushOut(a, a.r); a.stun = Math.max(a.stun || 0, small ? S.small : S.heavy);
  }
  for (let i = 0; i < 9; i++) { const o = rand(-34, 34), q = part(wk.x + ca * 50 - sa * o, wk.y + sa * 50 + ca * o, ca * rand(80, 200), sa * rand(80, 200), 0.45, 8, 'rgba(170,155,135,.35)', 0.9, 14); q.kind = 3; }
  feelShake(HEARTH_HITS.length ? 5 : 2.5); feelKick(ca, sa, HEARTH_HITS.length ? 5 : 3); if (HEARTH_HITS.length) feelStop(0.05);
  AU.play(HEARTH_HITS.length ? 'ram' : 'swing', 1, wk.x, wk.y); recordNoise(300, wk);
}
function hearthHud(wk) {
  const S = HEARTH.sh, f = wk.shHp == null ? 1 : wk.shHp / S.hp, fuel = wk.ammo / HEARTH.ammo, low = fuel < 0.2;
  pnAmmo('<b class="' + (wk.ammo === 0 ? 'empty' : low ? 'lowa' : '') + '">' + Math.ceil(fuel * 100) + '</b><small>% FUEL</small>', wk.ammo === 0 ? pnNote('OUT OF FUEL', 'r') : pnNote('FLAMETHROWER'), fuel, low ? 'low' : '');
  pnTileSet('stimTxt', pnTile('RMB', '', wk.shOut > 0 ? Math.ceil(wk.shOut) + 's' : Math.ceil(f * 100) + '%', 'SHIELD', wk.shOut > 0 ? pnNote('DOWN') : pnBar(f)), wk.shOut > 0 ? 'none warn' : 'rkt');
  HUD.set('shFill', 'width', (f * 100).toFixed(1) + '%');
}

/* ---------- top-down arms, drawn in the torso's frame (x forward, light from the top left) by drawWalker and paintWalker ---------- */
function vehMetal(x, y, w, h, a, b, c) { // a lit metal box
  const ra = VEH_TOP.a, lx = LIGHT_X * Math.cos(ra) + LIGHT_Y * Math.sin(ra), ly = LIGHT_Y * Math.cos(ra) - LIGHT_X * Math.sin(ra);
  ctx.fillStyle = metalFill(x + w / 2 + lx * w / 2, y + h / 2 + ly * h / 2, x + w / 2 - lx * w / 2, y + h / 2 - ly * h / 2, a || '#a8aeb6', b || '#5c6168', c || '#2a2d32');
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill(); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1; ctx.stroke();
}
const VEH_TOP = { a: 0 };
function vehTopFlash(x, y, k, l) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,205,110,' + k * 0.9 + ')'; l *= 0.6 + Math.random() * 0.7; ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x + l, y); ctx.lineTo(x, y + 3); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go; }
function vehTopPod(wk, dark) { // the Oathkeeper's rocket pod
  const rc = wk.recR * 2.5; vehMetal(-10 - rc, 11, 30, 18); ctx.fillStyle = '#f2c230'; ctx.fillRect(-8 - rc, 11.5, 3, 17);
  for (let k = 0; k < 4; k++) { const ty = 15.5 + (k % 2) * 9, tx = k < 2 ? 2 : 11; ctx.fillStyle = '#0c0d0f'; ctx.beginPath(); ctx.arc(tx - rc, ty, 3.2, 0, TAU); ctx.fill(); if (k < wk.rockets && !dark) { ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.arc(tx - rc + 0.6, ty, 1.8, 0, TAU); ctx.fill(); } }
}
function vehTopRotary(wk, dark, painted) { // painted: the baked torso is already down, only live bits go on top
  if (painted) { if (!dark && wk.recC > 0.5) vehTopFlash(50, -22.4, wk.recC, 15); return; }
  VEH_TOP.a = wk.torsoA; const rc = wk.recC * 1.5, s = wk.brl || 0;
  for (let i = 0; i < 6; i++) { const q = Math.sin(s + i * TAU / 6); if (Math.cos(s + i * TAU / 6) < -0.2) continue; ctx.fillStyle = q < 0 ? '#8d949c' : '#4a5058'; ctx.fillRect(14 - rc, -20 + q * 3.6 - 0.9, 34, 1.8); }
  ctx.fillStyle = '#23262b'; ctx.fillRect(28 - rc, -25, 3, 10); ctx.fillRect(44 - rc, -24.6, 3, 9.2);
  vehMetal(-8 - rc, -28, 24, 15); ctx.fillStyle = '#f2c230'; ctx.fillRect(10 - rc, -27.5, 2.4, 14); ctx.fillStyle = '#2a2e34'; ctx.beginPath(); ctx.arc(-2 - rc, -13, 6, 0, TAU); ctx.fill();
  if (!dark && wk.recC > 0.5) vehTopFlash(48, -20, wk.recC, 15);
  vehTopPod(wk, dark);
}
function vehTopHearth(wk, dark, painted) {
  VEH_TOP.a = wk.torsoA; const t = G.t, sh = wk.sh || 0, rc = wk.recC * 1.2;
  // left arm: tank, nozzle and pilot flame
  if (!painted) { vehMetal(-12, -28, 22, 14, '#d08a5a', '#8a3b22', '#3f1a10'); ctx.fillStyle = '#16191d'; ctx.fillRect(10 - rc, -23.4, 24, 5); vehMetal(30 - rc, -25, 9, 8, '#8c929a', '#474c53', '#1f2226'); }
  if (!dark) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(120,190,255,.8)'; ctx.beginPath(); ctx.arc(41, -21, 1.8 + Math.sin(t * 20) * 0.5, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = go; if (wk.firing) vehTopFlash(39, -21, 1, 22); }
  // right arm and the plate: at the side when lowered, across the front when raised
  const push = wk.recR * 9, x = lerp(8, 46, sh) + push, y = lerp(27, 1, sh), w = lerp(34, 54, sh), an = lerp(0, Math.PI / 2, sh);
  ctx.strokeStyle = '#3a3f46'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-2, 18); ctx.lineTo(lerp(4, 24, sh), lerp(23, 22, sh)); ctx.lineTo(x - 2 * sh, y); ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate(an); VEH_TOP.a += an;
  vehMetal(-w / 2, -3.5, w, 7, '#d59a6c', '#8f4426', '#44200f'); ctx.fillStyle = '#e8dfc8'; ctx.fillRect(-w / 2 + 3, -3, w - 6, 1.6); ctx.fillStyle = '#26292e'; for (const f of [-0.42, 0, 0.42]) ctx.fillRect(w * f - 1.2, -3.5, 2.4, 7);
  if (wk.shHit > 0) { ctx.fillStyle = 'rgba(255,240,180,' + wk.shHit * 5 + ')'; ctx.fillRect(-w / 2, -4, w, 8); }
  if (wk.shOut > 0) { ctx.fillStyle = 'rgba(10,8,8,.55)'; ctx.fillRect(-w / 2, -3.5, w, 7); }
  ctx.restore();
}
function vehTopLauncher(c, gx, gy, K, s) { // stubby drum launcher on the roof ring (world position, scale)
  if (pvOk('v-rgl')) { pvRot(ctx, 'v-rgl', gx, gy, c.gunA, -c.rec * 3, 0, s); if (c.heat > 0.4) pvFlash('v-rgl', gx, gy, c.gunA, -c.rec * 3, 0, s, '#ff5a20', (c.heat - 0.4) * 0.35); if (c.rec > 0.6) pvMuzzle(gx + Math.cos(c.gunA) * 29, gy + Math.sin(c.gunA) * 29, c.gunA, c.rec, 13, 3); return; }
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(c.gunA); ctx.scale(K, K); VEH_TOP.a = c.gunA; const rc = c.rec * 3;
  ctx.fillStyle = '#14171a'; ctx.fillRect(4 - rc, -3, 17, 6); vehMetal(15 - rc, -3.8, 6, 7.6); ctx.fillStyle = '#2c3036'; ctx.beginPath(); ctx.arc(1, 0, 7.5, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(215,225,232,.35)'; ctx.lineWidth = 1; ctx.stroke();
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.round(c.heat * 6) * 0.5; ctx.fillStyle = '#d99a3a'; ctx.beginPath(); ctx.arc(1 + Math.cos(a) * 4.8, Math.sin(a) * 4.8, 1.5, 0, TAU); ctx.fill(); }
  if (c.heat > 0.4) { ctx.fillStyle = 'rgba(255,110,40,' + (c.heat - 0.4) * 0.8 + ')'; ctx.fillRect(8 - rc, -2.4, 12, 4.8); }
  if (c.rec > 0.6) vehTopFlash(21, 0, c.rec, 13);
  ctx.restore();
}

/* ---------- stratagems and 2.5D sheets ---------- */
gearCallins([
  { id: 'skiff', name: 'Kite Skiff', code: 'LDRRU', cd: 120, delay: 1.5, kind: 'pod', pod: 'skiff', icon: 'skiff', cat: 'weapon', uses: 3, tint: '#4fc3ff', desc: 'E to ride · fast, fragile, guns ahead', land(pod) { spawnRover(pod.x, pod.y, SKIFF); } },
  { id: 'bulwarkmech', name: 'Hearthguard Walker', code: 'LDURL', cd: 260, delay: 2, kind: 'pod', pod: 'bulwarkmech', icon: 'bulwarkmech', cat: 'weapon', uses: 2, tint: '#4fc3ff', desc: 'E to board · flames and a front shield', land(pod) { spawnWalker(pod.x, pod.y, HEARTH); } },
], { skiff: { c: 8, r: 1 }, bulwarkmech: { c: 12, r: 2 } });
GEAR.sets.push('g-vehicles');
GEAR.sheets.push(() => {
  const L = SAVE.loadout || [], on = id => L.includes(id), out = [];
  if (on('skiff')) out.push('veh-skiff', 'veh-rider');
  if (on('bulwarkmech')) out.push('mech-legs', 'mech-pilot', 'veh-hearth', 'veh-hshield');
  if (on('walker') && vehOpt('walker').id) out.push('veh-rotary');
  if (on('rover') && vehOpt('rover').id) out.push('veh-rgl');
  return out;
});
