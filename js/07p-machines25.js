/* 2.5D player machines: walker, rover, turrets, emplacements and their gunner, Breakwater wall, Stormrod pylon, shield emitter (see 07p-player25.js).
   Each draws from its baked parts at true height; pivots, lamps and muzzles come from the atlas meta. Tall things that top-down draws straight
   away (pylon, emitter, the wall's panels one by one) are put into the depth queue by the pl25...Q functions, which return false for the old art. */
const MC25_ON = () => P25.on && PL25.ready && paintOn();
const MC25_ROT = { x: 0, y: 0 };
function mc25Rot(a, x, y) { const c = Math.cos(a), s = Math.sin(a); MC25_ROT.x = x * c - y * s; MC25_ROT.y = x * s + y * c; return MC25_ROT; } // shared object
/* world-y shift for a flat light or label that belongs z above the ground at x, y; 0 in the top-down view */
function mc25Up(x, y, z) { return V25.on ? v25Lift(groundZ(x, y) + z) : 0; }
/* muzzle flash of the 2D renderer and of the turrets: along heading a from point m of the part (upright frame) */
function mc25Flash(a, m, k, len, w) {
  if (PL25.shade || k <= 0.3) return; const q = pl25At(a, m), c = Math.cos(a), s = Math.sin(a) * V25.KY; pvMuzzle(q.x, q.y, Math.atan2(s, c), k, len * Math.hypot(c, s), w);
}
/* red sight line from a muzzle at mx, my, mz above the ground down to the aiming height (world frame) */
function mc25Laser(mx, my, mz) {
  const t = aimPoint(700), gz = groundZ(mx, my), tx = t.x, ty = t.y + v25Lift(gz + V25.AIM_Z); my += v25Lift(gz + mz);
  const g = ctx.createLinearGradient(mx, my, tx, ty); g.addColorStop(0, 'rgba(255,60,40,.35)'); g.addColorStop(0.7, 'rgba(255,60,40,.3)'); g.addColorStop(1, 'rgba(255,60,40,0)');
  ctx.strokeStyle = g; ctx.lineWidth = 1.2 / SCALE; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.fillStyle = 'rgba(255,70,50,.85)'; ctx.beginPath(); ctx.ellipse(tx, ty, 3.6 / SCALE, 3.6 / SCALE / V25.KY, 0, 0, TAU); ctx.fill();
}
function mc25Label(s, x, y) { ctx.fillStyle = '#bfe8ff'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillText(s, x, y); }
function mc25Ring(x, y, r) { ctx.strokeStyle = 'rgba(255,210,60,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y + mc25Up(x, y, 0), r, 0, TAU); ctx.stroke(); } // you are here

/* ---------- where the machine you control fires from (g25Muzzle in 08h, pl25ShotZ in 07p-soldier25) ---------- */
const MC25_M = { x: 0, y: 0, z: 0 };
function mc25At(x, y, a, m) { const q = mc25Rot(a, m[0], m[1]); MC25_M.x = x + q.x; MC25_M.y = y + q.y; MC25_M.z = m[2]; return MC25_M; }
function mc25Gun(p) { // the baked muzzle of the gun in use, null on foot
  const M = PL25.meta; if (!PL25.ready) return null;
  if (p.mech) { const T = M[mc25Torso(p.mech)]; return T ? mc25At(p.mech.x, p.mech.y, p.mech.torsoA, T.muzzle) : null; }
  if (p.car && p.car.K === SKIFF) { const c = p.car, m = M['veh-skiff'] && M['veh-skiff'].muzzle; if (!m) return null; const g = mc25At(c.x, c.y, c.a, [m[0], m[1] * (c.side === 1 ? 1 : -1), m[2]]); g.z += skiffZ(c); return g; }
  if (p.car) { const c = p.car, G0 = M[mc25Roof(c)]; if (!G0) return null; const o = mc25Rot(c.a, G0.at[0], 0), x = c.x + o.x, y = c.y + o.y; return mc25At(x, y, c.gunA, G0.muzzle); }
  if (p.emp) { const e = p.emp, D = M[e.d.kind === 'cannon' ? 'tur-atgun' : 'tur-hmg']; return D ? mc25At(e.x, e.y, e.gun, D.muzzle[0]) : null; }
  return null;
}
function pl25MachMuzzle(x, y) { const p = G.player, m = p && !p.dead && V25.on ? mc25Gun(p) : null; return m && Math.hypot(m.x - x, m.y - y) < 26 ? m : null; } // a flash at x, y is this gun's
/* height a shot leaves at: your machine's gun, a turret or the drone; 0 = fired on foot */
function pl25MachShotZ(p, b) { return b.from === 2 ? 36 : p.mech ? (b.blast ? 91 : 80) : p.car ? (p.car.K === SKIFF ? 15 : 50) : p.emp ? 35 : 0; }
/* gear pack vehicles (05g-vehicles): the sheets of this kind of walker and roof gun, and what a mission loads for the picked option */
function mc25Torso(wk) { return wk.K === HEARTH ? 'veh-hearth' : wk.K === VEH_ROTARY ? 'veh-rotary' : 'mech-torso'; }
function mc25Roof(c) { return c.K === VEH_LAUNCH ? 'veh-rgl' : 'mech-rgun'; }
for (const [id, own, base] of [['walker', 'veh-rotary', ['mech-legs', 'mech-pilot', 'mech-torso']], ['rover', 'veh-rgl', ['mech-rover', 'mech-driver', 'mech-wheel', 'mech-rgun']]])
  Object.defineProperty(PL25_CALL, id, { get: () => vehOpt(id).id ? base.slice(0, 3 - (id === 'walker')).concat(own) : base });

/* ---------- walker (drawWalker): legs, torso on its bob, pilot ---------- */
function pl25Walker(wk) {
  const dark = wk.doom > 0 || wk.spent > 0, own = mc25Torso(wk), body = dark && own === 'mech-torso' ? 'mech-torsow' : own, hearth = wk.K === HEARTH; if (!pl25Ok(body, 'mech-legs', 'mech-pilot') || hearth && !pl25Ok('veh-hshield')) return false; // new kinds have no wreck sheet
  const P = PL25, t = G.t, dep = wk.deploy > 0 ? 1 - wk.deploy : 1, s = 0.72 + 0.28 * (1 - (1 - dep) * (1 - dep)), mL = P.meta['mech-legs'], mT = P.meta[own];
  const f = wk.mv < 0.25 ? 8 : Math.round((((wk.step % 2) + 2) % 2) * 4) % 8, i = pl25Yaw(wk.torsoA, 32), a = i / 32 * TAU, kick = wk.recC * 1.6 + wk.recR * 2, dx = -Math.cos(a) * kick, dy = -Math.sin(a) * kick;
  if (wk.pilot && !P.shade) mc25Ring(wk.x, wk.y, 40);
  pl25Begin(wk.x, wk.y, 0); if (!wk.pilot) pl25Fade(wk, wk.x, wk.y, 30, 105);
  P.fl = wk.hitT > 0 ? wk.hitT / 0.12 * 0.45 : 0; pl25Cell('mech-legs', f * 16 + pl25Yaw(wk.legA, 16), 0, 0, 0, null, s);
  P.z = mL.bob[f] * s; P.ga = dark ? (own === 'mech-torso' ? 0.85 : 0.1) : wk.pilot ? 0.9 : 0.5;
  if (wk.doom > 0 && Math.sin(t * 30) > 0) P.fl = 0.5;
  if (hearth) { // the shield's own shadow holds the torso too, so in the shadow pass it stands in for both
    const push = wk.recR * 9 * (wk.sh || 0); if (!P.shade) { pl25Cell(body, i, -Math.cos(a) * wk.recC, -Math.sin(a) * wk.recC, 0, null, s); if (wk.pilot) pl25Cell('mech-pilot', i, 0, 0, 0, armourTrim(), s); }
    const f0 = P.fl; if (wk.shHit > 0) P.fl = Math.max(P.fl, wk.shHit * 4); if (wk.shOut > 0) P.ga = 0.05; pl25Cell('veh-hshield', ((wk.sh || 0) > 0.5 ? 32 : 0) + i, Math.cos(a) * push, Math.sin(a) * push, 0, null, s); P.fl = f0;
  } else { pl25Cell(body, i, dx, dy, 0, null, s); if (wk.pilot) pl25Cell('mech-pilot', i, dx, dy, 0, armourTrim(), s); }
  if (!P.shade) {
    if (wk.doom > 0) { if (Math.sin(t * 30) > 0) pl25Lamp(a, [0, 0, 85 * s], '255,60,30', 60, 0.55); }
    else if (!dark) {
      if (Math.sin(t * 3) > 0.5) { const c = wk.pilot ? '125,255,90' : '255,210,60'; pl25Lamp(a, mT.lamps[2], c, 5, 0.9); }
      if (mT.pilot) pl25Lamp(a, mT.pilot, '110,180,255', wk.firing ? 9 : 5, 0.8);
      if (wk.recC > 0.5 && !g25On()) mc25Flash(a, mT.muzzle, wk.recC, 16, 3.6);
    }
  }
  pl25End(); if (P.shade) return;
  if (wk.pilot) { const m = mc25At(wk.x, wk.y, wk.torsoA, mT.muzzle); mc25Laser(m.x, m.y, m.z); return; }
  if (wk.deploy > 0 || dark) return;
  const p = G.player; if (p.dead || d2(p.x, p.y, wk.x, wk.y) >= 220 * 220) return; // parked: bars and a prompt when you are close
  const y = wk.y + mc25Up(wk.x, wk.y, 118); bar(wk.x, y - 8, 44, wk.hp / wk.maxHp, wk.hp < wk.maxHp * 0.3 ? '#ff5a3c' : '#4fc3ff');
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(wk.x - 22, y - 2, 44, 3); ctx.fillStyle = '#ffd27a'; ctx.fillRect(wk.x - 21, y - 1.5, 42 * clamp(wk.ammo / walkerK(wk).ammo, 0, 1), 2);
  mc25Label(walkerK(wk).label + (wk.near ? ' ' + usePrompt() + ' BOARD' : ''), wk.x, y - 14);
}

/* ---------- rover (drawRover): body with three steering frames, driver, roof gun on its ring ---------- */
function pl25Rover(c) {
  if (c.K === SKIFF) return pl25Skiff(c);
  const roof = mc25Roof(c), body = c.hp < c.maxHp * 0.3 ? 'mech-roverw' : 'mech-rover'; if (!pl25Ok(body, roof, 'mech-driver')) return false;
  const P = PL25, dep = c.deploy > 0 ? 1 - c.deploy : 1, s = 0.8 + 0.2 * (1 - (1 - dep) * (1 - dep)), i = pl25Yaw(c.a, 32), a = i / 32 * TAU, g = pl25Yaw(c.gunA, 32), ga = g / 32 * TAU, mR = P.meta['mech-rover'], mG = P.meta[roof];
  if (c.driver && !P.shade) mc25Ring(c.x, c.y, 44);
  pl25Begin(c.x, c.y, 0); if (!c.driver) pl25Fade(c, c.x, c.y, 30, 48); const fl = P.fl = c.hitT > 0 ? c.hitT / 0.12 * 0.45 : 0;
  P.ga = c.driver ? 0.9 : 0.12; pl25Cell(body, (c.steer < -0.21 ? 0 : c.steer > 0.21 ? 2 : 1) * 32 + i, 0, 0, 0, null, s); if (!P.shade) pl25Wheels(c, i, c.steer < -0.21 ? 0 : c.steer > 0.21 ? 2 : 1, s);
  P.fl = 0; P.ga = 0.85; if (c.driver) pl25Cell('mech-driver', i, 0, 0, 0, armourTrim(), s);
  const o = mc25Rot(a, mG.at[0] * s, 0), rc = c.rec * 2.5 * s, gx = o.x - Math.cos(ga) * rc, gy = o.y - Math.sin(ga) * rc; P.fl = fl; pl25Cell(roof, g, gx, gy, 0, null, s);
  if (!P.shade) {
    if (c.driver) { for (const m of mR.lamps) pl25Lamp(a, m, '255,245,210', 6, 0.8); for (const m of mR.tail) pl25Lamp(a, m, '255,50,30', 4, 0.7); }
    ctx.translate(gx, gy * V25.KY); if (c.heat > 0.05 && mG.hot) mc25Heat(ga, mG.hot, c.heat, 2.8, s); if (c.rec > 0.5 && !g25On()) mc25Flash(ga, mG.muzzle, c.rec, 11, 2.4);
  }
  pl25End(); if (P.shade) return;
  if (c.driver) { const b = mc25Rot(c.a, mG.at[0], 0), m = mc25At(c.x + b.x, c.y + b.y, c.gunA, mG.muzzle); mc25Laser(m.x, m.y, m.z); return; }
  const p = G.player; if (c.deploy > 0 || p.dead || d2(p.x, p.y, c.x, c.y) >= 220 * 220) return;
  const y = c.y + mc25Up(c.x, c.y, 62); bar(c.x, y - 6, 40, c.hp / c.maxHp, c.hp < c.maxHp * 0.3 ? '#ff5a3c' : '#4fc3ff'); mc25Label(roverK(c).label + (c.near ? ' ' + usePrompt() + ' DRIVE' : ''), c.x, y - 12);
}
/* Kite Skiff (05g-vehicles): three baked banks, the rider over it, floating on skiffZ */
function pl25Skiff(c) {
  if (!pl25Ok('veh-skiff', 'veh-rider')) return false;
  const P = PL25, dep = c.deploy > 0 ? 1 - c.deploy : 1, s = 0.8 + 0.2 * dep, y32 = pl25Yaw(c.a, 32), a = y32 / 32 * TAU, i = skiffLean(c) * 32 + y32, z = skiffZ(c), M = P.meta['veh-skiff'], low = c.hp < c.maxHp * 0.3;
  if (c.driver && !P.shade) mc25Ring(c.x, c.y, 40);
  pl25Begin(c.x, c.y, z); if (!c.driver) pl25Fade(c, c.x, c.y, 26, 40);
  P.fl = c.hitT > 0 ? c.hitT / 0.12 * 0.45 : 0; P.ga = c.driver ? (low && Math.sin(G.t * 22) > 0.4 ? 0.25 : 0.95) : 0.15; pl25Cell('veh-skiff', i, 0, 0, 0, null, s);
  if (c.driver) { P.fl = 0; P.ga = 0.85; pl25Cell('veh-rider', i, 0, 0, 0, armourTrim(), s); }
  if (!P.shade && c.driver) {
    pl25Lamp(a, M.lamp, '255,245,210', 7, 0.85); pl25Lamp(a, M.tail, c.boosting ? '140,225,255' : '255,60,40', c.boosting ? 20 + Math.random() * 6 : 5, c.boosting ? 1 : 0.7);
    if (c.rec > 0.5 && !g25On()) mc25Flash(a, [M.muzzle[0], M.muzzle[1] * (c.side || 1), M.muzzle[2]], c.rec, 10, 2);
  }
  pl25End(); if (P.shade) return;
  if (c.driver) { skiffSight(c, mc25Up(c.x, c.y, 13 + z)); return; }
  const p = G.player; if (c.deploy > 0 || p.dead || d2(p.x, p.y, c.x, c.y) >= 220 * 220) return;
  const y = c.y + mc25Up(c.x, c.y, 46); bar(c.x, y - 6, 36, c.hp / c.maxHp, low ? '#ff5a3c' : '#4fc3ff'); mc25Label(SKIFF.label + (c.near ? ' ' + usePrompt() + ' RIDE' : ''), c.x, y - 12);
}
/* a hot barrel glows between two points of the gun */
function mc25Heat(a, m, heat, w, k) {
  const q = pl25At(a, m[0], k), x = q.x, y = q.y, r = pl25At(a, m[1], k), go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,' + (150 - 110 * heat | 0) + ',50,' + heat * 0.7 + ')'; ctx.lineWidth = w * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(r.x, r.y); ctx.stroke(); ctx.globalCompositeOperation = go;
}

/* ---------- turrets (drawTurret): fixed base, turning head ---------- */
const MC25_TUR = { sentry: ['tur-sentry', 0], mortar: ['tur-mortar', 1], rsentry: ['tur-rsentry', 2] };
function pl25Turret(t) {
  const T = MC25_TUR[t.type] || MC25_TUR.sentry, n = T[0]; if (!pl25Ok('tur-base', n)) return false;
  const P = PL25, D = TURRET_DEF[t.type], M = P.meta[n], p = G.player, per = TURRET_PER[t.type] * (hasModule('robotics', 3) ? 0.77 : 1), dur = Math.min(0.07, per * 0.6), kick = clamp((t.fireT - per + dur) / dur, 0, 1);
  if (!P.shade && (t.ringT > 0 || (!p.dead && d2(p.x, p.y, t.x, t.y) < 60 * 60))) { // range: for a few seconds after landing, and while you stand next to it
    const al = t.ringT > 0 ? Math.min(1, t.ringT) : 0.7, y = t.y + mc25Up(t.x, t.y, 0);
    ctx.setLineDash([8, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(120,255,110,' + 0.35 * al + ')'; ctx.beginPath(); ctx.arc(t.x, y, D.range, 0, TAU); ctx.stroke();
    if (D.minR) { ctx.strokeStyle = 'rgba(255,120,80,' + 0.3 * al + ')'; ctx.beginPath(); ctx.arc(t.x, y, D.minR, 0, TAU); ctx.stroke(); } ctx.setLineDash([]);
  }
  const i = pl25Yaw(t.ang, 32), a = i / 32 * TAU, ca = Math.cos(a), sa = Math.sin(a), mor = t.type === 'mortar', rc = kick * M.recoil * (t.type === 'sentry' ? 0.6 : 1), h = mor ? rc * M.dir[0] : rc, on = t.type === 'sentry' || Math.sin(G.t * 4) > 0;
  pl25Begin(t.x, t.y, 0); pl25Fade(t, t.x, t.y, 20, 48); pl25Cell('tur-base', T[1], 0, 0, 0); P.ga = on ? 0.9 : 0.2; pl25Cell(n, i, -ca * h, -sa * h, mor ? -rc * M.dir[2] : 0);
  if (!P.shade) {
    pl25Lamp(a, M.lamp, mor ? '120,255,90' : t.type === 'rsentry' ? '255,170,90' : '255,70,60', 5, on ? 0.6 : 0.12);
    if (mor) { if (kick > 0.4) { const q = pl25At(a, M.muzzle[0]); ctx.fillStyle = 'rgba(200,200,190,' + kick * 0.5 + ')'; ctx.beginPath(); ctx.arc(q.x, q.y - 6, 6 + (1 - kick) * 8, 0, TAU); ctx.fill(); } }
    else if (t.type === 'rsentry') { if (kick > 0.3) for (const m of M.exhaust) pl25Lamp(a, m, '255,170,80', 14, kick * 0.9); }
    else mc25Flash(a, M.muzzle[t.ammo & 1], kick, 12, 2.6);
  }
  pl25End(); if (P.shade) return;
  const low = (t.life < 5 || t.ammo <= Math.ceil(t.maxAmmo * 0.1)) && Math.sin(G.t * 14) > 0, y = t.y + mc25Up(t.x, t.y, 74); // ammo over time left; blinks near the end
  bar(t.x, y - 6, 34, t.ammo / t.maxAmmo, low ? '#ff5a3c' : mor ? '#7dff5a' : t.type === 'rsentry' ? '#ff9a3a' : '#4fc3ff');
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(t.x - 18, y, 36, 3); ctx.fillStyle = low ? '#ff9a7a' : '#aab4c0'; ctx.fillRect(t.x - 17, y + 0.5, 34 * clamp(t.life / t.maxLife, 0, 1), 2);
}

/* ---------- gun emplacements (drawGunNest): nest, saddle, gunner, gun; the gunner is drawn here, not by drawPlayer ---------- */
const MC25_GUNNER = { x: -6.5 }; // he leans back from the saddle point so his hands meet the grips
function mc25GunnerOk() { const wt = sol25Wt(); return pl25Ok(sol25Name('sol-', 'pistol', wt), sol25Name('sol-legs-', 'stand', wt)); }
function mc25NestOk(e) { return e.d.kind === 'cannon' ? pl25Ok('tur-atbase', 'tur-atgun', 'tur-atseat') : pl25Ok('tur-hmgbase', 'tur-hmg', 'tur-hmgseat'); }
function pl25Manned(p) { return V25.on && !!p.emp && MC25_ON() && mc25NestOk(p.emp) && mc25GunnerOk(); } // drawPlayer then only draws his marks
function pl25Nest(e) {
  if (!mc25NestOk(e)) return false;
  const P = PL25, at = e.d.kind === 'cannon', k = 1 - clamp(e.deploy / 1.1, 0, 1), ks = 0.55 + 0.45 * k, gun = at ? 'tur-atgun' : 'tur-hmg', M = P.meta[gun], i = pl25Yaw(e.gun, 32), a = i / 32 * TAU, ca = Math.cos(a), sa = Math.sin(a), rc = e.rec * M.recoil, p = G.player, man = e.man && p.emp === e && mc25GunnerOk(), back = sa < -0.3;
  const draw = () => { pl25Begin(e.x, e.y, 0); if (!e.man) pl25Fade(e, e.x, e.y, 30, 44); P.fl = e.hitT > 0 ? 0.5 : 0; pl25Cell(gun, i, -ca * rc, -sa * rc, 0, null, ks);
    if (!P.shade) { if (M.barrel && e.heat > 0.05) { ctx.translate(-ca * rc, -sa * rc * V25.KY); mc25Heat(a, M.barrel, e.heat, 7, ks); } if (man && e.rec > 0.5 && !g25On()) mc25Flash(a, M.muzzle[0], e.rec, at ? 22 : 14, at ? 5 : 3); } pl25End(); };
  pl25Begin(e.x, e.y, 0); if (!e.man) pl25Fade(e, e.x, e.y, 30, 44); pl25Cell(at ? 'tur-atbase' : 'tur-hmgbase', pl25Yaw(e.base, 16), 0, 0, 0); if (!back) pl25Cell(at ? 'tur-atseat' : 'tur-hmgseat', i, 0, 0, 0, null, ks); pl25End();
  if (back) { draw(); pl25Begin(e.x, e.y, 0); if (!e.man) pl25Fade(e, e.x, e.y, 30, 44); pl25Cell(at ? 'tur-atseat' : 'tur-hmgseat', i, 0, 0, 0, null, ks); pl25End(); }
  if (man) pl25Gunner(p, e, a, i, back); if (!back) draw();
  if (P.shade) return; const y = e.y + mc25Up(e.x, e.y, 74);
  if (man) { const m = mc25At(e.x, e.y, e.gun, M.muzzle[0]); mc25Laser(m.x, m.y, m.z); }
  if (e.near) { ctx.textAlign = 'center'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#c8ffb8'; ctx.fillText((at ? 'CANNON' : 'HMG') + ' ' + usePrompt(), e.x, y - 8); }
  if (e.hp < e.maxHp) empBar(e.x, y - 2, e.hp / e.maxHp, 34);
}
/* the soldier at the gun: feet planted, both hands out on the grips; cape and pack hang behind him */
function pl25Gunner(p, e, a, i, back) {
  const P = PL25, wt = sol25Wt(), col = armourTrim(), ca = Math.cos(a), sa = Math.sin(a), body = sol25Name('sol-', 'pistol', wt), legs = sol25Name('sol-legs-', 'stand', wt), z = Math.sin(G.t * 2) * 0.25 - 0.3, kk = MC25_GUNNER.x - e.rec * (e.d.kind === 'cannon' ? 2 : 0.8), bx = ca * kk, by = sa * kk;
  pl25Begin(p.x, p.y, 0);
  if (P.shade) { P.a = 0.75; pl25Cell(legs, pl25Yaw(a, 16), bx, by, 0); pl25Cell(body, i, bx, by, z); pl25End(); sol25Pack(p, 0); return; }
  P.solT = G.t; if (p.inv > 0 && Math.sin(G.t * 30) > 0) P.fl = 0.4;
  const id = p.pack ? p.pack.id : 'field', n = 'kit-pack-' + id, hang = () => { if (pl25Ok(SOL25_CAPE[0])) pl25Cell(SOL25_CAPE[0], i, bx, by, z, col); if (pl25Ok(n)) pl25Cell(n, i, bx, by, z, col); };
  if (!back && sa > 0.05) hang(); pl25Cell(legs, pl25Yaw(a, 16), bx, by, 0, col); pl25Cell(body, i, bx, by, z, col); if (back || sa <= 0.05) hang(); gearRun('body25', i, bx, by, z);
  pl25End(); sol25Pack(p, 0);
}

/* ---------- Breakwater wall: five panels and two posts, each its own entry in the depth queue, so bugs and the soldier sort along it ---------- */
function mc25WallAt(e, b) { const L = e.d.len, u = b < 5 ? L / 5 * (b + 0.5) - L / 2 : (b === 5 ? -1 : 1) * (L / 2 + PL25.meta['tur-wpost'].off); return mc25Rot(e.ang, u, b < 5 ? (b % 2 ? 1 : -1) * 0.4 : 0); }
function pl25WallQ(e) { // from drawEmplace
  if (e.d.kind !== 'wall' || !MC25_ON() || !pl25Ok('tur-wall', 'tur-wpost')) return false;
  for (let b = 0; b < 7; b++) V25Q.add(v25Key(e.y + mc25WallAt(e, b).y, 0), pl25WallPart, e, b);
  if (e.hp < e.maxHp) V25Q.add(v25Key(Math.max(e.y1, e.y2) + 8, 0), pl25WallBar, e); return true;
}
function pl25WallPart(e, b) {
  const P = PL25, k = 1 - clamp(e.deploy / 0.7, 0, 1), s = 0.8 + 0.2 * k, dmg = 1 - e.hp / e.maxHp, q = mc25WallAt(e, b), x = q.x, y = q.y, low = e.hp < e.maxHp * 0.3, i = pl25Yaw(e.ang, 32);
  pl25Begin(e.x + x, e.y + y, 0); if (!P.shade) { const key = 'fa' + b, o = e[key] || (e[key] = {}); pl25Fade(o, e.x + x, e.y + y, 16, 36); } P.a *= Math.min(1, k * 1.6); P.fl = e.hitT > 0 ? 0.35 : 0;
  if (b < 5) pl25Cell('tur-wall', (dmg < 0.2 ? 0 : Math.min(2, Math.floor(dmg * 2.6 + ((e.seed * 7 + b * 3) % 5) / 10))) * 32 + i, 0, 0, 0, null, s);
  else { const on = !low || Math.sin(G.t * 10) > 0; P.ga = on ? 0.9 : 0; pl25Cell('tur-wpost', (low ? 32 : 0) + i, 0, 0, 0, null, s); if (on) pl25Lamp(0, P.meta['tur-wpost'].lamp, low ? '255,74,50' : '125,255,106', 7, 0.7); }
  pl25End();
}
function pl25WallBar(e) { empBar(e.x, Math.min(e.y1, e.y2) + mc25Up(e.x, e.y, 54), e.hp / e.maxHp, 40); }

/* ---------- Stormrod pylon and the emitter under a shield dome (flat calls in the old code: queued here) ---------- */
const STORM25_Z = 77.4; // the ball its arcs leave from
function pl25TowerQ(t) { if (!V25.on || !MC25_ON() || !pl25Ok('tur-stormrod')) return false; V25Q.add(v25Key(t.y, 0), pl25Tower, t); return true; } // from drawArsGround
function pl25Tower(t) {
  const P = PL25, D = TOWER_DEF[t.kind], p = G.player, up = t.deploy > 0 ? 1 - t.deploy / 0.8 : 1, s = 0.4 + 0.6 * up, lit = t.zapT > 0;
  if (!P.shade && !p.dead && d2(p.x, p.y, t.x, t.y) < (D.selfR + 70) ** 2) { ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,90,60,' + (0.45 + 0.25 * Math.sin(G.t * 10)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y + mc25Up(t.x, t.y, 0), D.selfR, 0, TAU); ctx.stroke(); ctx.setLineDash([]); } // too close: it zaps you
  pl25Begin(t.x, t.y, 0); pl25Fade(t, t.x, t.y, 18, 85); P.ga = lit ? 1 : 0.6; pl25Cell('tur-stormrod', lit ? 1 : 0, 0, 0, 0, null, s);
  pl25Lamp(0, [0, 0, STORM25_Z * s], '150,225,255', lit ? 30 : 18, lit ? 1 : 0.35 + 0.25 * Math.sin(G.t * 8)); pl25End(); if (P.shade) return;
  const f = t.life / t.maxLife, y = t.y + mc25Up(t.x, t.y, 98); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(t.x - 14, y, 28, 3); ctx.fillStyle = f < 0.15 ? '#ff6a4a' : '#9fe8ff'; ctx.fillRect(t.x - 14, y, 28 * f, 3);
}
function pl25EmitterQ(s) { if (!V25.on || !MC25_ON() || !pl25Ok('tur-emitter')) return false; V25Q.add(v25Key(s.y, 0), pl25Emitter, s); return true; } // from paintEmitters
function pl25Emitter(s) { const k = 0.8 + 0.2 * Math.sin(G.t * 6); pl25Begin(s.x, s.y, 0); PL25.ga = k; pl25Cell('tur-emitter', 0, 0, 0, 0); pl25Lamp(0, PL25.meta['tur-emitter'].lamp, '120,220,255', 12, 0.6 * k); pl25End(); }
pl25Shadows('drawWalker', 'drawRover', 'drawTurret', 'drawGunNest', 'pl25WallPart', 'pl25Tower', 'pl25Emitter');
