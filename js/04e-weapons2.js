/* ===================== support weapons with their own mechanics (added 2026-12-10) =====================
   ccannon  EC-9 Lodestar   hold to charge, release to fire a piercing bolt; no ammo, a cool-down after each shot; overcharge fires it
   tube     DT-2 Gavel      one-shot anti-tank tube; the pod holds two, a fired tube is thrown away
   acannon  AC-5 Thresher   flak autocannon, pen 3; tops up 5 rounds at a time, an empty gun takes clip, clip, bolt
   beam     HB-3 Searline   short continuous beam, damage climbs on one target, heat; spare heat sinks act as mags
   Loaded after 04c-injury and before 05-callins (so CALLIN_BY_ID sees the new stratagems). Hooks live in 04-entities
   (updatePlayer, startReload), 05-callins (pod landing, pickUpWeapon), 08-fx (w2Lights), 09-render (draw, drawPlayer,
   drawCrosshair, pod label) and 10-hud (weapon panel, previews, ICON/WSIL). */
Object.assign(WEAPONS, {
  ccannon: { name: 'EC-9 Lodestar', short: 'LODESTAR', w2: 'charge', heavy: true, recoil: 10, mag: 1, mags: 0, maxMags: 0, rate: 0.3, dmg: 620, spread: 0, speed: 6000, reload: 0, range: 1100, sound: 'chargefire', color: '#a8f4ff', pierce: true, pen: 4, charge: 1.2, over: 0.6, cool: 4, long: 32, gh: 6, flags: 'No ammo. Overcharge and it fires by itself' },
  tube: { name: 'DT-2 Gavel', short: 'GAVEL', w2: 'tube', recoil: 14, mag: 1, mags: 0, maxMags: 0, rate: 0.5, dmg: 0, impact: 1100, blast: { r: 60, dmg: 220 }, spread: 0, speed: 620, reload: 0, range: 950, sound: 'tube', color: '#ff8a3a', backblast: true, pen: 5, stock: 3, long: 30, gh: 8, flags: 'One shot, then you drop it. The pod holds three' },
  acannon: { name: 'AC-5 Thresher', short: 'THRESHER', w2: 'clip', heavy: true, recoil: 7, mag: 10, clip: 5, mags: 8, maxMags: 10, rate: 0.32, dmg: 0, impact: 130, ipen: 3, blast: { r: 34, dmg: 70 }, ff: 0.4, spread: 0.025, speed: 1300, reload: 1.4, bolt: 0.8, range: 950, sound: 'acannon', color: '#ffc85a', pen: 3, long: 32, gh: 6, flags: 'Flak shells. Reloads 5 at a time; an empty gun takes two clips and the bolt' },
  beam: { name: 'HB-3 Searline', short: 'SEARLINE', w2: 'beam', mag: 1, mags: 4, maxMags: 6, rate: 0.05, dmg: 120, dmgMax: 380, ramp: 1.4, heatT: 3.2, coolR: 0.45, ventT: 5, spread: 0, speed: 1, reload: 1.8, range: 340, sound: 'beam', color: '#ff6a3a', pen: 3, long: 26, gh: 5, flags: 'Hurts more the longer it stays on one bug. Overheats; spare heat sinks act as mags' },
});
{ // new stratagems go in after the other support weapons (before the walker), so the loadout picker groups them
  const at = CALLINS.findIndex(c => c.id === 'walker');
  CALLINS.splice(at < 0 ? CALLINS.length - 1 : at, 0,
    { id: 'ccannon', name: 'Charge Cannon', code: 'DRLUR', cd: 140, delay: 1.5, kind: 'pod', pod: 'ccannon', icon: 'ccannon', cat: 'weapon', tint: '#4fc3ff', desc: 'Hold to charge · unlimited ammo' },
    { id: 'tube', name: 'Gavel Tubes', code: 'DLLRU', cd: 60, delay: 1.5, kind: 'pod', pod: 'tube', icon: 'tube', cat: 'weapon', tint: '#4fc3ff', desc: '2 single-use anti-tank tubes' },
    { id: 'acannon', name: 'Autocannon', code: 'DLDRL', cd: 120, delay: 1.5, kind: 'pod', pod: 'acannon', icon: 'acannon', cat: 'weapon', tint: '#4fc3ff', desc: 'Flak · reload before empty' },
    { id: 'beam', name: 'Heat Beam', code: 'DRRLD', cd: 110, delay: 1.5, kind: 'pod', pod: 'beam', icon: 'beam', cat: 'weapon', tint: '#4fc3ff', desc: 'Sustained damage · swap heat sinks' });
}
Object.assign(UNLOCK_COST, { ccannon: { c: 8, r: 1 }, tube: { c: 5, r: 0 }, acannon: { c: 8, r: 1 }, beam: { c: 7, r: 0 } });

const W2 = { tubes: [], bolts: [], beam: null, world: null };

/* ---------- pure state machines (tested in logic.mjs) ---------- */
/* charge cannon: trig = trigger held. Returns 'fire' when the shot goes off (let go at full, or held 'over' s past full). */
function chargeStep(w, d, dt, trig) {
  if (w.cool > 0) { w.charge = 0; w.over = 0; return null; }
  if (trig) {
    w.charge = Math.min(1, (w.charge || 0) + dt / d.charge);
    if (w.charge >= 1) { w.over = (w.over || 0) + dt; if (w.over >= d.over) return 'fire'; }
    return null;
  }
  if (w.charge >= 1) return 'fire'; // let go at full charge
  w.charge = Math.max(0, (w.charge || 0) - dt * 3); w.over = 0; // let go early: it winds down
  return null;
}
/* heat beam: returns 'fire' while the beam is on, 'over' on the frame it overheats; cools after 0.35 s off the trigger */
function beamStep(w, d, dt, firing) {
  if (w.vent > 0) { w.vent = Math.max(0, w.vent - dt); w.heat = w.vent / d.ventT; return null; } // no sinks left: a slow vent
  if (firing) { w.heat = (w.heat || 0) + dt / d.heatT; w.calm = 0; if (w.heat >= 1) { w.heat = 1; return 'over'; } return 'fire'; }
  w.calm = (w.calm || 0) + dt; if (w.calm > 0.35) w.heat = Math.max(0, (w.heat || 0) - dt * d.coolR);
  return null;
}
/* autocannon reload plan: with rounds left it tops up one clip (only when a whole clip fits); empty = clip, clip, bolt */
function clipPlan(w, d) {
  if (w.needBolt && w.ammo > 0) return ['bolt'];
  if (w.mags <= 0 || w.ammo > d.mag - d.clip) return null;
  if (w.ammo > 0) return ['clip'];
  return w.mags >= 2 ? ['clip', 'clip', 'bolt'] : ['clip', 'bolt'];
}
function w2RelMul(p) { return (p.cur === 1 && hasModule('engineering', 3) ? 0.75 : 1) * (armourHas('hands') ? 0.75 : 1) * (injured('arm') ? INJ.armReload : 1); }
function w2StageTime(p, d, s) { return (s === 'bolt' ? d.bolt : d.reload) * w2RelMul(p); }

/* ---------- reloads (R, automatic, and the dive/jump branch of updatePlayer) ---------- */
function w2StartReload(p, w) {
  const d = w.def;
  if (p.reloadT > 0 || p.dead) return;
  if (d.w2 === 'clip') {
    const plan = clipPlan(w, d); if (!plan) return;
    w.plan = plan; w.stage = 0; p.reloadT = p.reloadMax = w2StageTime(p, d, plan[0]);
    if (plan[0] === 'clip') { const md = decal(p.x + rand(-6, 6), p.y + rand(-6, 6), 3, '#3a3326', 6); md.rot = p.ang + rand(-1, 1); } // the empty stripper clip drops
    AU.play(plan[0] === 'bolt' ? 'acbolt' : 'acclip');
    if (plan.length > 1) bark('reload');
  } else if (d.w2 === 'beam') {
    if (w.mags <= 0 || w.vent > 0 || (w.heat || 0) < 0.12) return;
    p.reloadT = p.reloadMax = d.reload * w2RelMul(p); w.swap = true;
    AU.play('sinkout'); w2Sink(p, w);
  }
}
function w2ReloadTick(p, w, dt) {
  const d = w.def;
  p.reloadT -= dt;
  if (d.w2 === 'beam' && Math.random() < dt * 30) w2Steam(p, 0.8);
  if (p.reloadT > 0) return;
  p.reloadT = 0;
  if (d.w2 === 'beam') { w.heat = 0; w.mags--; w.swap = false; AU.play('sinkin'); return; }
  if (d.w2 !== 'clip' || !w.plan) return;
  const s = w.plan[w.stage];
  if (s === 'clip') { w.ammo = Math.min(d.mag, w.ammo + d.clip); w.mags--; if (w.plan.includes('bolt')) w.needBolt = true; }
  else if (s === 'bolt') w.needBolt = false;
  if (++w.stage < w.plan.length) { const n = w.plan[w.stage]; p.reloadT = p.reloadMax = w2StageTime(p, d, n); AU.play(n === 'bolt' ? 'acbolt' : 'acclip'); }
  else w.plan = null;
}

/* ---------- every frame, whatever is in hand (cool-downs, tube disposal, fx lifetimes) ---------- */
function w2Tick(p, dt) {
  if (W2.world !== G.world) { W2.world = G.world; W2.tubes.length = 0; W2.bolts.length = 0; W2.beam = null; }
  for (const w of p.weapons) {
    if (!w || !w.def.w2) continue;
    if (w.cool > 0) { w.cool = Math.max(0, w.cool - dt); if (w.cool === 0 && curWeapon() === w) AU.play('chargeready'); }
    if (w.def.w2 === 'beam') { if (!w.on && w.vent <= 0 && !(p.reloadT > 0 && curWeapon() === w)) beamStep(w, w.def, dt, false); w.on = false; }
  }
  const t = p.weapons[1];
  if (t && t.spent != null && (t.spent -= dt) <= 0) w2DropTube(p, t);
  for (let i = W2.bolts.length - 1; i >= 0; i--) if ((W2.bolts[i].life -= dt) <= 0) W2.bolts.splice(i, 1);
  for (let i = W2.tubes.length - 1; i >= 0; i--) {
    const tb = W2.tubes[i]; tb.life -= dt;
    if (tb.h > 0 || tb.vh > 0) { tb.x += tb.vx * dt; tb.y += tb.vy * dt; tb.rot += tb.spin * dt; tb.vh -= 900 * dt; tb.h = Math.max(0, tb.h + tb.vh * dt); if (tb.h === 0) { tb.vh = tb.bounce ? 0 : 120; tb.bounce = true; tb.spin *= 0.3; tb.vx *= 0.4; tb.vy *= 0.4; if (tb.vh === 0) { tb.vx = tb.vy = 0; } } }
    if (tb.life <= 0) W2.tubes.splice(i, 1);
  }
  if (W2.beam && (W2.beam.life -= dt) <= 0) W2.beam = null;
}
function w2DropTube(p, t) { // the spent tube goes over the shoulder and stays on the ground a while
  const a = p.ang + Math.PI * 0.75;
  W2.tubes.push({ x: p.x + Math.cos(a) * 8, y: p.y + Math.sin(a) * 8, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, h: 14, vh: 160, rot: p.ang, spin: rand(-9, 9), life: 45, bounce: false });
  if (W2.tubes.length > 12) W2.tubes.shift();
  AU.play('tubedrop', 0, p.x, p.y);
  if (p.weapons[1] === t) {
    p.weapons[1] = null;
    const more = G.pods.some(pd => pd.kind === 'weapon' && pd.weap.id === 'tube' && d2(pd.x, pd.y, p.x, p.y) < 900 * 900);
    msg(more ? 'Tube spent. Grab the next one' : 'Tube spent', '#4fc3ff');
    if (p.cur === 1) swapWeapon(0);
  }
}

/* ---------- firing: replaces the generic weapon block of updatePlayer for w2 weapons ---------- */
function w2Fire(p, w, d, dt, held) {
  p.fireT -= dt;
  if (p.reloadT > 0) { w2ReloadTick(p, w, dt); return; }
  const raw = mouse.down && !mouse.consumed, blocked = G.menu.ready || G.menu.open || (held && !d.oneHand) || p.sprint, trig = raw && !blocked;
  if (!mouse.down) p.trigLock = false;
  if (d.w2 === 'charge') {
    if (w.lock && !raw) w.lock = false;
    if (blocked && w.charge > 0) { w.charge = Math.max(0, w.charge - dt * 3); w.over = 0; return; }
    const was = w.charge || 0, r = chargeStep(w, d, dt, trig && !w.lock);
    if (w.charge > 0) { const k = w.charge + (w.over || 0) / d.over * 0.6; AU.loop('chargehum', 0.45 + 0.55 * w.charge); AU.tune('chargehum', k); if (Math.random() < dt * 14 * w.charge) w2Sparks(p, w.over > 0 ? '#ff8a6a' : '#bff6ff', 1); }
    if (was < 1 && w.charge >= 1) AU.play('chargewarn');
    if (r === 'fire') w2FireCharge(p, w, d);
  } else if (d.w2 === 'tube') {
    if (w.spent == null && trig && p.fireT <= 0 && w.ammo > 0) { w.ammo = 0; w2Shot(p, w, d); w.spent = 0.45; }
  } else if (d.w2 === 'clip') {
    if (!trig || p.fireT > 0) return;
    if (w.needBolt && w.ammo > 0) { w2StartReload(p, w); return; } // a reload was cut short before the bolt
    if (w.ammo > 0) { w.ammo--; COMBAT.lowMag(w); w2Shot(p, w, d); if (w.ammo === 0 && w.mags > 0) w2StartReload(p, w); }
    else if (w.mags > 0) w2StartReload(p, w);
    else { AU.play('empty'); p.fireT = 0.3; msg('Out of ammo'); const pw = p.weapons[0]; swapWeapon(p.cur === 1 && pw.ammo + pw.mags > 0 ? 0 : 2); }
  } else if (d.w2 === 'beam') {
    if (w.vent > 0) { beamStep(w, d, dt, false); if (Math.random() < dt * 18) w2Steam(p, 0.6); return; }
    if ((w.heat || 0) >= 1) { w2Overheat(p, w); return; }
    const r = trig ? beamStep(w, d, dt, true) : null;
    if (r) { w.on = true; w2Beam(p, w, d, dt); if (r === 'over') w2Overheat(p, w); }
    else { w.tgt = null; w.lockT = 0; }
  }
}
function w2Overheat(p, w) {
  msg(w.mags > 0 ? 'Overheated: swapping the heat sink' : 'Overheated: venting', '#ff8a4a'); AU.play('vent');
  if (w.mags > 0) { w.heat = 1; w2StartReload(p, w); } else { w.vent = w.def.ventT; w.heat = 1; }
  w.tgt = null; w.lockT = 0;
}
/* a projectile shot (tube and autocannon), with the same feel as the generic weapons */
function w2Shot(p, w, d) {
  const mx = p.x + Math.cos(p.ang) * 20, my = p.y + Math.sin(p.ang) * 20, a = p.ang + (Math.random() - 0.5) * d.spread * (injured('arm') ? INJ.armSpread : 1);
  const b = fireBullet(mx, my, a, d.speed, d.dmg, 0, d.range / d.speed, d.blast, d.color);
  if (b && d.blast) armAt(b, mx, my, d.blast.r + 20, d.range); // bursts at the crosshair (04-entities)
  if (b) { b.pen = d.pen; b.impact = d.impact || 0; b.ipen = d.ipen || 0; b.ff = d.ff == null ? null : d.ff; b.pb = 16; b.src = d.w2 === 'tube' ? 'your own Gavel' : 'your own autocannon'; }
  G.shots++; p.fireT = d.rate;
  muzzleFx(mx, my, p.ang, true, null, muzzleKind(d)); addLight(mx, my, 210, '255,190,110', 0.07, 1.3);
  if (d.backblast) for (let i = 0; i < 8; i++) part(p.x - Math.cos(p.ang) * 14, p.y - Math.sin(p.ang) * 14, -Math.cos(p.ang + rand(-0.5, 0.5)) * 140, -Math.sin(p.ang + rand(-0.5, 0.5)) * 140, 0.6, 7, 'rgba(200,200,200,.6)', 0.9, 16);
  else { const ea = p.ang + Math.PI / 2 + rand(-0.3, 0.3); brass(p.x + Math.cos(p.ang) * 8, p.y + Math.sin(p.ang) * 8, ea, 3.64); } // a big brass case
  G.shake = Math.max(G.shake, d.backblast ? 6 : 3);
  G.kick.x -= Math.cos(p.ang) * d.recoil; G.kick.y -= Math.sin(p.ang) * d.recoil; G.bloom = Math.min(14, G.bloom + d.recoil * 0.9);
  const kick = d.backblast ? 120 : 40; p.vx -= Math.cos(p.ang) * kick; p.vy -= Math.sin(p.ang) * kick;
  AU.play(d.sound);
  recordNoise(520 * (hasModule('scramblers', 3) ? 0.7 : 1), p);
}
/* the end of a straight line from the muzzle: the first rock (or the range) */
function w2RayEnd(x0, y0, ca, sa, range) { if (G.world.h25) range = s25Ray(x0, y0, ca, sa, range); /* 2.5D: cliffs too (04l) */ for (let s = 8; s < range; s += 8) if (rockHit(x0 + ca * s, y0 + sa * s, 0)) return s; return range; }
function w2FireCharge(p, w, d) {
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), mx = p.x + ca * 20, my = p.y + sa * 20;
  const b = fireBullet(mx, my, p.ang, d.speed, d.dmg, 0, d.range / d.speed, null, d.color);
  if (b) { b.pierce = true; b.hits = []; b.pen = d.pen; b.pb = 16; }
  const L = w2RayEnd(mx, my, ca, sa, d.range);
  W2.bolts.push({ x0: mx, y0: my, x1: mx + ca * L, y1: my + sa * L, life: 0.4, max: 0.4 });
  w.charge = 0; w.over = 0; w.lock = true; w.cool = w.coolMax = d.cool * (hasModule('engineering', 3) ? 0.75 : 1);
  G.shots++; p.fireT = d.rate;
  muzzleFx(mx, my, p.ang, true); addLight(mx, my, 300, '150,235,255', 0.15, 1.6); addLight(mx + ca * L, my + sa * L, 140, '150,235,255', 0.2, 1.2);
  for (let i = 0; i < 14; i++) { const s = Math.random() * L; part(mx + ca * s, my + sa * s, rand(-40, 40), rand(-40, 40), rand(0.2, 0.5), 2, '#bff6ff', 0.85); }
  G.shake = Math.max(G.shake, 7); G.kick.x -= ca * d.recoil; G.kick.y -= sa * d.recoil; G.bloom = Math.min(14, G.bloom + 9);
  p.vx -= ca * 150; p.vy -= sa * 150;
  AU.play('chargefire'); recordNoise(520 * (hasModule('scramblers', 3) ? 0.7 : 1), p);
}
/* the heat beam: a hitscan each frame to the first bug (or rock); damage lands in 0.1 s ticks and climbs while the target stays the same */
function w2Beam(p, w, d, dt) {
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), x0 = p.x + ca * 8, y0 = p.y + sa * 8;
  const L = w2RayEnd(x0, y0, ca, sa, d.range);
  queryAliens(x0 + ca * L / 2, y0 + sa * L / 2, L / 2 + ALIEN_REACH);
  let best = null, bt = L;
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under) continue;
    const ax = a.x - x0, ay = a.y - y0, t = ax * ca + ay * sa, R = a.r + 3; if (t < -R || t > bt + R) continue;
    const perp = Math.abs(ax * sa - ay * ca); if (perp >= R || (G.world.h25 && !s25RayHits(a, t))) continue;
    const tt = Math.max(0, t - Math.sqrt(R * R - perp * perp)); if (tt < bt) { bt = tt; best = a; }
  }
  if (best !== w.tgt) { w.tgt = best; w.lockT = 0; } else if (best) w.lockT = (w.lockT || 0) + dt;
  const ramp = best ? Math.min(1, w.lockT / d.ramp) : 0, x1 = x0 + ca * bt, y1 = y0 + sa * bt;
  W2.beam = { x0: p.x + ca * 30, y0: p.y + sa * 30, x1, y1, hit: !!best, ramp, heat: w.heat, life: 0.05 };
  w.tick = (w.tick || 0) - dt;
  if (w.tick <= 0) {
    w.tick = 0.1; G.shots++;
    if (best) { const hk = damageAlien(best, (d.dmg + (d.dmgMax - d.dmg) * ramp) * 0.1, ca * 60, sa * 60, false, d.pen); G.hits++; G.hitMark.t = 0.12; G.hitMark.kill = best.hp <= 0; G.hitMark.kind = hk; if (hk === 'bounce') w.lockT = 0; }
  }
  if (Math.random() < dt * 40) part(x1, y1, rand(-70, 70), rand(-70, 70), rand(0.15, 0.35), 2, Math.random() < 0.5 ? '#ffd27a' : '#ff7a3a', 0.85);
  if (!best && bt < d.range && Math.random() < dt * 8) decal(x1, y1, 5, 'rgba(30,20,15,.35)', 1); // scorches the rock face
  addLight(x1, y1, 80 + 60 * ramp, '255,120,60', 0.05, 0.9);
  G.bloom = Math.min(6, G.bloom + dt * 4);
  AU.loop('beam', 0.6 + 0.4 * ramp); AU.tune('beam', ramp);
  recordNoise(260 * (hasModule('scramblers', 3) ? 0.7 : 1), p);
}
function w2Steam(p, k) { const a = p.ang + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1), q = part(p.x + Math.cos(p.ang) * 14, p.y + Math.sin(p.ang) * 14, Math.cos(a) * rand(30, 70), Math.sin(a) * rand(30, 70) - 20, rand(0.6, 1.1), rand(5, 8), 'rgba(225,225,230,' + (0.35 * k) + ')', 0.94, 18); q.kind = 3; }
function w2Sparks(p, col, n) { for (let i = 0; i < n; i++) { const mx = p.x + Math.cos(p.ang) * 36, my = p.y + Math.sin(p.ang) * 36; part(mx, my, rand(-60, 60), rand(-60, 60), 0.2, 1.6, col, 0.85); } }
function w2Sink(p, w) { const a = p.ang + Math.PI / 2; part(p.x + Math.cos(p.ang) * 10, p.y + Math.sin(p.ang) * 10, Math.cos(a) * 120, Math.sin(a) * 120, 0.9, 3.5, '#ff6a3a', 0.86); for (let i = 0; i < 6; i++) w2Steam(p, 1); }

/* ---------- pods ---------- */
function w2PodLand(pod) { // after 05-callins turns the pod into a weapon pickup
  const d = pod.weap.def;
  if (d.w2 === 'tube') { pod.weap.mags = 0; pod.stock = d.stock - 1 + (hasModule('engineering') ? 1 : 0); } // Engineering Bay: a third tube instead of a spare mag
  if (d.w2 === 'charge') pod.weap.mags = 0;
}
function w2KeepPod(pod) { // pickUpWeapon: a tube pod keeps its other tubes
  if (!(pod.stock > 0)) return false;
  pod.stock--; pod.weap = makeWeapon(pod.weap.id); return true;
}
function w2PodTxt(wp, pod) {
  const d = wp.def;
  if (d.w2 === 'tube') return 'GAVEL ×' + (1 + (pod && pod.stock || 0));
  if (d.w2 === 'charge') return d.short + (wp.cool > 0 ? ' ' + Math.ceil(wp.cool) + 's' : '');
  if (d.w2 === 'clip') return d.short + ' ' + (wp.ammo + wp.mags * d.clip);
  return d.short + ' ' + (wp.mags + 1) + ' SINKS';
}
function drawW2Pod(pod) { // the rack of spare tubes next to the pod
  if (!pod.stock) return;
  for (let k = 0; k < pod.stock; k++) {
    if (paintRackTube(pod.x + 4 + k * 6, pod.y + 9 + k * 4)) continue;
    ctx.save(); ctx.translate(pod.x + 4 + k * 6, pod.y + 9 + k * 4); ctx.rotate(-0.3);
    ctx.fillStyle = '#2e3640'; ctx.fillRect(-17, -4.5, 34, 9); ctx.fillStyle = '#6e7a4e'; ctx.fillRect(-14, -3, 28, 6); ctx.fillStyle = '#e0c84a'; ctx.fillRect(10, -3, 2, 6);
    ctx.restore();
  }
}

/* ---------- drawing ---------- */
function drawW2Ground(vis) { // spent tubes on the ground (and in the air for a moment)
  if (V25.on && pl25Hook(pl25Tubes)) return;
  for (const tb of W2.tubes) {
    if (!vis(tb.x, tb.y, 30)) continue;
    const a = Math.min(1, tb.life / 3);
    if (paintGroundTube(tb, a)) continue;
    ctx.globalAlpha = a * 0.35; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(tb.x, tb.y + 4, 19, 6, tb.rot, 0, TAU); ctx.fill();
    ctx.globalAlpha = a; ctx.save(); ctx.translate(tb.x, tb.y - tb.h); ctx.rotate(tb.rot);
    ctx.fillStyle = '#16191e'; ctx.fillRect(-18, -5.5, 36, 11); // dark outline so it reads on any ground
    ctx.fillStyle = '#7a8a56'; ctx.fillRect(-17, -4.5, 34, 9); ctx.fillStyle = 'rgba(230,240,190,.35)'; ctx.fillRect(-17, -4.5, 34, 2.2);
    ctx.fillStyle = '#16191e'; ctx.fillRect(14, -4.5, 3, 9); ctx.fillStyle = '#2a2a24'; ctx.beginPath(); ctx.arc(17, 0, 3, 0, TAU); ctx.fill(); ctx.fillStyle = '#e0c84a'; ctx.fillRect(4, -4.5, 2, 9); ctx.fillRect(-11, -4.5, 2, 9);
    ctx.restore(); ctx.globalAlpha = 1;
  }
}
function drawW2Fx() {
  if (air25On()) return; // 2.5D: 07p-air25
  const p = G.player, go = ctx.globalCompositeOperation, gz = p ? v25Flat(p.x, p.y) : 0, gun = v25Lift(V25.AIM_Z); // 2.5D: his ground, and the gun above it
  if (V25.on) ctx.translate(0, gz + gun);
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const b of W2.bolts) { // charge cannon bolt: a thick white-blue line that thins out
    const f = b.life / b.max;
    ctx.strokeStyle = 'rgba(90,200,255,' + 0.45 * f + ')'; ctx.lineWidth = 16 * f + 2; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,252,255,' + f + ')'; ctx.lineWidth = 4 * f + 1; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
    const dx = b.x1 - b.x0, dy = b.y1 - b.y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    ctx.strokeStyle = 'rgba(170,235,255,' + 0.7 * f + ')'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b.x0, b.y0);
    for (let s = 30; s < L; s += 30) { const o = Math.sin(s * 0.11 + b.life * 40) * 9 * f; ctx.lineTo(b.x0 + dx * s / L + nx * o, b.y0 + dy * s / L + ny * o); }
    ctx.lineTo(b.x1, b.y1); ctx.stroke();
  }
  const bm = W2.beam;
  if (bm) { // heat beam: an orange glow and a hot core that whitens as the damage climbs
    const fl = 0.8 + 0.2 * Math.random();
    ctx.strokeStyle = 'rgba(255,90,40,' + 0.35 * fl + ')'; ctx.lineWidth = 9 + 5 * bm.ramp; ctx.beginPath(); ctx.moveTo(bm.x0, bm.y0); ctx.lineTo(bm.x1, bm.y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,' + (170 + 70 * bm.ramp | 0) + ',' + (90 + 140 * bm.ramp | 0) + ',' + fl + ')'; ctx.lineWidth = 2 + 1.5 * bm.ramp; ctx.beginPath(); ctx.moveTo(bm.x0, bm.y0); ctx.lineTo(bm.x1, bm.y1); ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,160,' + fl + ')'; ctx.beginPath(); ctx.arc(bm.x1, bm.y1, 4 + 4 * bm.ramp, 0, TAU); ctx.fill();
  }
  if (V25.on) ctx.translate(0, -gun);
  if (p && !p.dead && p.dropT <= 0 && !p.mech && !p.car) {
    const w = curWeapon();
    if (w && w.def.w2 === 'charge' && (w.charge > 0 || w.cool > 0)) { // the charge ring round the soldier, and the orb at the muzzle
      const ov = w.over > 0, col = ov ? '255,' + (90 + 80 * Math.random() | 0) + ',70' : '140,230,255';
      if (w.charge > 0) {
        ctx.strokeStyle = 'rgba(' + col + ',.85)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, 27, -Math.PI / 2, -Math.PI / 2 + TAU * w.charge); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + col + ',.2)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, 27, 0, TAU); ctx.stroke();
        const mx = p.x + Math.cos(p.ang) * 38, my = p.y + gun + Math.sin(p.ang) * 38, r = 2 + 6 * w.charge + (ov ? Math.random() * 3 : 0);
        ctx.fillStyle = 'rgba(' + col + ',.5)'; ctx.beginPath(); ctx.arc(mx, my, r * 1.8, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(240,252,255,.95)'; ctx.beginPath(); ctx.arc(mx, my, r * 0.7, 0, TAU); ctx.fill();
      } else { ctx.strokeStyle = 'rgba(255,140,70,.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 27, -Math.PI / 2, -Math.PI / 2 + TAU * (w.cool / (w.coolMax || w.def.cool))); ctx.stroke(); }
    }
  }
  if (V25.on) ctx.translate(0, -gz);
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}
/* light and glow maps (called from renderLighting) */
function w2Lights(L, E) {
  if (air25On()) return; // 2.5D: 07p-air25
  for (const b of W2.bolts) { const f = b.life / b.max; for (let k = 0; k <= 4; k++) { const x = b.x0 + (b.x1 - b.x0) * k / 4, y = b.y0 + (b.y1 - b.y0) * k / 4; L(x, y, 120, '140,225,255', 0.6 * f); E(x, y, 30, '170,235,255', f); } }
  const bm = W2.beam; if (bm) for (let k = 0; k <= 3; k++) { const x = bm.x0 + (bm.x1 - bm.x0) * k / 3, y = bm.y0 + (bm.y1 - bm.y0) * k / 3; L(x, y, 70, '255,110,50', 0.5); E(x, y, 14 + 8 * bm.ramp, '255,140,70', 0.8); }
  const p = G.player;
  if (p && !p.dead && !p.mech && !p.car && p.dropT <= 0) { const w = curWeapon(); if (w && w.def.w2 === 'charge' && w.charge > 0) { const mx = p.x + Math.cos(p.ang) * 38, my = p.y + Math.sin(p.ang) * 38; L(mx, my, 60 + 90 * w.charge, '140,230,255', 0.7 * w.charge); E(mx, my, 10 + 14 * w.charge, '170,240,255', w.charge); } }
}
/* the gun in the soldier's hands (drawPlayer, after the generic body of the gun) */
function drawW2Gun(p, w, bx, long, gh) {
  const d = w.def, my = 2.5 + gh / 2, ex = bx + long;
  if (d.w2 === 'charge') {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(bx + 4, 1, 10, gh + 3);
    const c = w.cool > 0 ? 'rgba(255,140,70,' + (0.3 + 0.5 * w.cool / (w.coolMax || d.cool)) + ')' : 'rgba(140,230,255,' + (0.45 + 0.55 * (w.charge || 0)) + ')';
    ctx.strokeStyle = c; ctx.lineWidth = 1.3; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(bx + 17 + k * 4.5, my, 1.4, gh / 2 + 1.6, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = '#3a424c'; ctx.fillRect(ex - 3, my - 3.5, 4, 7);
  } else if (d.w2 === 'tube') {
    if (w.spent != null) return; // already on its way to the ground
    ctx.fillStyle = '#5e6c44'; ctx.fillRect(-8, 1.5, long + 4, gh); ctx.fillStyle = 'rgba(220,235,180,.3)'; ctx.fillRect(-8, 1.5, long + 4, 2);
    ctx.fillStyle = '#1a1d22'; ctx.fillRect(ex - 6, 1, 4, gh + 1); ctx.fillRect(-9, 2, 2, gh - 1); ctx.fillStyle = '#e0c84a'; ctx.fillRect(ex - 12, 1.5, 1.5, gh);
    ctx.fillStyle = '#22262c'; ctx.fillRect(6, -1.5, 6, 3); // flip-up sight
  } else if (d.w2 === 'clip') {
    ctx.fillStyle = '#2a2e34'; ctx.fillRect(bx + 6, -3, 8, 5.5); // top-loaded clip
    ctx.fillStyle = '#c9a14a'; const n = w.ammo > 5 ? 5 : w.ammo; for (let k = 0; k < n; k++) ctx.fillRect(bx + 6.5 + k * 1.5, -4.5, 1, 2);
    ctx.fillStyle = '#3a3f46'; ctx.fillRect(ex - 3, my - 4, 5, 8); ctx.fillStyle = '#16191e'; ctx.fillRect(ex - 1.5, my - 4, 1, 8); // muzzle brake
  } else if (d.w2 === 'beam') {
    const h = w.heat || 0, vent = w.vent > 0 || w.swap;
    ctx.fillStyle = '#2a2e34'; for (let k = 0; k < 4; k++) ctx.fillRect(bx + 6 + k * 3, vent ? -3.5 : -1.5, 1.6, vent ? 4.5 : 2.5); // cooling fins (open while venting)
    if (h > 0.05) { ctx.fillStyle = 'rgba(255,' + (120 - 80 * h | 0) + ',40,' + (0.25 + 0.7 * h) + ')'; ctx.fillRect(bx + 12, my - 1.6, long - 13, 3.2); }
    ctx.fillStyle = '#ffb08a'; ctx.fillRect(ex, my - 1.5, 1.6, 3);
  }
}
/* the crosshair ring: charge / cool-down, heat, or the autocannon's clip marks. Returns true when it drew. */
function w2Cross(x, y, bl, p, wp) {
  const d = wp.def; if (d.w2 === 'tube') return false;
  const R = 22 + bl, a0 = Math.PI * 0.38, span = Math.PI * 0.76;
  const arc = (f, col) => { ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, a0 - span, a0); ctx.stroke(); if (f > 0) { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, R, a0, a0 - span * clamp(f, 0, 1), true); ctx.stroke(); } };
  const label = (t, col) => { ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(t, x, y + 40 + bl); ctx.fillStyle = col; ctx.fillText(t, x, y + 40 + bl); };
  if (d.w2 === 'charge') {
    if (wp.cool > 0) { arc(1 - wp.cool / (wp.coolMax || d.cool), '#ff8a4a'); label('COOLING ' + Math.ceil(wp.cool) + 's', '#ff8a4a'); }
    else if (wp.charge > 0) { // a full ring round the crosshair while charging
      const ov = wp.over > 0, col = ov ? (Math.sin(G.t * 40) > 0 ? '#ff5a4a' : '#ffd0c0') : '#9ff0ff';
      ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + TAU * wp.charge); ctx.stroke();
      if (wp.charge >= 1) label(ov ? 'OVERCHARGE' : 'RELEASE', col);
    }
    return true;
  }
  if (d.w2 === 'beam') {
    const h = wp.heat || 0, hot = wp.vent > 0 || p.reloadT > 0;
    arc(p.reloadT > 0 ? 1 - p.reloadT / (p.reloadMax || d.reload) : h, p.reloadT > 0 ? '#ffd23c' : h > 0.75 ? '#ff5a4a' : h > 0.45 ? '#ffb04a' : 'rgba(255,255,255,.75)');
    if (hot) label(p.reloadT > 0 ? 'NEW HEAT SINK' : 'VENTING ' + Math.ceil(wp.vent) + 's', '#ff8a4a'); else if (h > 0.75) label('HOT', '#ff5a4a');
    return true;
  }
  if (d.w2 === 'clip') {
    const rel = p.reloadT > 0, f = rel ? 1 - p.reloadT / (p.reloadMax || d.reload) : wp.ammo / d.mag;
    arc(f, rel ? '#ffd23c' : f <= 0.3 ? '#ff5a4a' : 'rgba(255,255,255,.75)');
    if (!rel) { const t = a0 - span * 0.5; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(t) * (R - 4), y + Math.sin(t) * (R - 4)); ctx.lineTo(x + Math.cos(t) * (R + 4), y + Math.sin(t) * (R + 4)); ctx.stroke(); } // the clip line
    if (rel && wp.plan) label(w2StageName(wp), '#ffd23c');
    else if (wp.needBolt && wp.ammo > 0) label('BOLT [R]', '#ffd23c');
    else if (wp.ammo === 0) label(wp.mags > 0 ? 'RELOAD [R]' : 'NO AMMO', '#ff5a4a');
    return true;
  }
  return false;
}
function w2StageName(w) { const s = w.plan[w.stage], nc = w.plan.filter(q => q === 'clip').length, i = w.plan.slice(0, w.stage + 1).filter(q => q === 'clip').length; return s === 'bolt' ? 'BOLT' : nc > 1 ? 'CLIP ' + i + '/' + nc : 'CLIP'; }

/* ---------- HUD weapon panel (10-hud updateHUD) ---------- */
function w2Hud(p, w, d) {
  let big, pips = '', f = 0, cls = 'w-bar';
  if (d.w2 === 'charge') {
    if (w.cool > 0) { big = '<span class="w2s hot">COOLING ' + Math.ceil(w.cool) + 's</span>'; f = 1 - w.cool / (w.coolMax || d.cool); cls += ' w2cool'; }
    else if (w.charge > 0) { big = '<span class="w2s ' + (w.over > 0 ? 'ov' : 'chg') + '">' + (w.charge < 1 ? 'CHARGING ' + Math.floor(w.charge * 100) + '%' : w.over > 0 ? 'OVERCHARGE' : 'RELEASE') + '</span>'; f = w.charge; cls += ' w2chg'; }
    else { big = '<span class="w2s ok">READY</span>'; f = 1; cls += ' w2chg'; }
    pips = '<em class="w2n">NO AMMO · HOLD TO CHARGE</em>';
  } else if (d.w2 === 'tube') {
    let spare = 0; for (const pd of G.pods) if (pd.kind === 'weapon' && pd.weap.id === 'tube' && d2(pd.x, pd.y, p.x, p.y) < 900 * 900) spare += 1 + (pd.stock || 0);
    big = w.spent != null ? '<span class="w2s hot">SPENT</span>' : '<b>1</b><small>/1</small>'; f = w.spent != null ? 0 : 1;
    pips = '<i class="tb' + (w.spent == null ? ' on' : '') + '"></i>' + (spare ? '<em class="w2n">+' + spare + ' IN POD</em>' : '<em class="w2n">LAST TUBE</em>');
  } else if (d.w2 === 'clip') {
    const rel = p.reloadT > 0;
    if (rel && w.plan) { big = '<span class="rl">RELOADING</span>'; f = 1 - p.reloadT / (p.reloadMax || d.reload); cls += ' rel';
      pips = w.plan.map((s, i) => '<span class="st' + (i < w.stage ? ' done' : i === w.stage ? ' on' : '') + '">' + (s === 'bolt' ? 'BOLT' : 'CLIP') + '</span>').join('<span class="st">›</span>');
    } else {
      big = '<b class="' + (w.ammo === 0 ? 'empty' : w.ammo <= 3 ? 'lowa' : '') + '">' + w.ammo + '</b><small>/' + d.mag + '</small>' + (w.needBolt && w.ammo > 0 ? '<small class="w2b"> BOLT</small>' : '');
      f = w.ammo / d.mag; if (w.ammo <= 3) cls += ' low';
      for (let i = 0; i < d.maxMags; i++) pips += '<i class="cl' + (i < w.mags ? ' on' : '') + '"></i>';
      pips = '<em class="w2n">CLIPS</em>' + pips + (w.mags === 0 && w.ammo <= 3 ? '<span class="noammo">NO SPARE CLIPS</span>' : '');
    }
  } else if (d.w2 === 'beam') {
    const h = w.heat || 0;
    if (p.reloadT > 0) { big = '<span class="rl">NEW SINK</span>'; f = 1 - p.reloadT / (p.reloadMax || d.reload); cls += ' rel'; }
    else if (w.vent > 0) { big = '<span class="w2s ov">VENTING ' + Math.ceil(w.vent) + 's</span>'; f = h; cls += ' w2ov'; }
    else { big = '<b class="' + (h > 0.75 ? 'empty' : h > 0.45 ? 'lowa' : '') + '">' + Math.round(h * 100) + '</b><small>% HEAT</small>'; f = h; cls += ' w2heat'; }
    for (let i = 0; i < d.maxMags; i++) pips += '<i class="sk' + (i < w.mags ? ' on' : '') + '"></i>';
    pips = '<em class="w2n">SINKS</em>' + pips + (w.mags === 0 ? '<span class="noammo">NO SPARE SINKS</span>' : '');
  }
  HUD.set('roundTxt', 'html', big); HUD.set('magPips', 'html', pips);
  HUD.set('ammoFill', 'width', (clamp(f, 0, 1) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', cls);
}

/* ---------- loadout previews (10-hud weaponStats / startWeaponDemo) ---------- */
function w2Stats(d) {
  if (d.w2 === 'charge') return [['Damage', d.dmg + ' · pierces', Math.min(1, Math.sqrt(d.dmg / 450))], ['Fire rate', d.charge + ' s charge', 0.25], ['Ammo', 'None · cools ' + d.cool + ' s', 1], ['Range', Math.round(d.range / 10) + ' m', Math.min(1, d.range / 1000)], ['Armour pen', 'Anti-tank', 1]];
  if (d.w2 === 'tube') return [['Damage', (d.impact + d.blast.dmg) + ' (direct hit)', 1], ['Fire rate', 'One shot', 0.1], ['Ammo', d.stock + ' tubes per pod', 0.2], ['Range', Math.round(d.range / 10) + ' m', d.range / 1000], ['Armour pen', 'Anti-tank (direct hit)', 1]];
  if (d.w2 === 'clip') return [['Damage', d.impact + ' + flak ' + d.blast.dmg, Math.min(1, Math.sqrt((d.impact + d.blast.dmg) / 450))], ['Fire rate', shotRate(d) + '/min', Math.min(1, 1 / d.rate / 15)], ['Magazine', d.mag + ' · ' + d.mags + ' clips of ' + d.clip, 0.1], ['Range', Math.round(d.range / 10) + ' m', d.range / 1000], ['Armour pen', PEN_NAME[d.pen], d.pen / 4]];
  return [['Damage', d.dmg + '→' + d.dmgMax + '/s on one bug', Math.min(1, Math.sqrt(d.dmgMax / 450))], ['Fire rate', 'Continuous', 1], ['Heat', d.heatT + ' s · ' + d.mags + ' spare sinks', 0.35], ['Range', Math.round(d.range / 10) + ' m', d.range / 1000], ['Armour pen', PEN_NAME[d.pen], d.pen / 4]];
}
/* each new weapon gets its own little demo loop at the same three dummy bugs */
function startW2Demo(cv, id, run) {
  const g = cv.getContext('2d'), d = WEAPONS[id], W = cv.width, H = cv.height, my = H / 2, X0 = 10;
  const bugs = [[W * 0.62, my - 14], [W * 0.78, my + 12], [W * 0.92, my - 4]].map((q, i) => ({ x: q[0], y: q[1], hx: q[0], r: 10, ang: Math.PI, type: ['skitter', 'spitter', 'hunter'][i], emerge: 0, flash: 0, burn: 0, slow: 0, leg: i, state: 0, kx: 0 }));
  if (id === 'tube' || id === 'acannon') bugs[1].type = 'brute', bugs[1].r = 18;
  const hit = (b, k) => { b.flash = 0.08; b.kx = Math.min(12, b.kx + k); };
  let t = 0, last = 0; const shots = [], fx = [];
  const loop = now => {
    if (!cv.isConnected || run !== WP_DEMO) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt;
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(0, my - 1, W, 2);
    for (const b of bugs) { b.flash -= dt; b.burn -= dt; b.kx *= Math.pow(0.02, dt); b.leg += dt * 0.35; b.x = b.hx + b.kx; }
    withCtx(g, () => { for (const b of bugs) drawAlien(b); });
    g.globalCompositeOperation = 'lighter';
    if (id === 'ccannon') { // 1.2 s charge, a bolt through all three, then a short cool-down bar
      const c = t % 3.2;
      if (c < 1.2) { const k = c / 1.2; g.strokeStyle = 'rgba(140,230,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(X0, my, 12, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke(); g.fillStyle = 'rgba(200,245,255,.9)'; g.beginPath(); g.arc(X0, my, 2 + 5 * k, 0, TAU); g.fill(); }
      else if (c < 1.55) { const f = 1 - (c - 1.2) / 0.35; g.strokeStyle = 'rgba(90,200,255,' + 0.5 * f + ')'; g.lineWidth = 10 * f + 2; g.beginPath(); g.moveTo(X0, my); g.lineTo(W, my); g.stroke(); g.strokeStyle = 'rgba(240,252,255,' + f + ')'; g.lineWidth = 3 * f + 1; g.stroke(); if (c - dt < 1.2) for (const b of bugs) hit(b, 10); }
      else { g.fillStyle = 'rgba(255,140,70,.6)'; g.fillRect(X0 - 6, my + 18, 30 * (c - 1.55) / 1.65, 3); }
    } else if (id === 'beam') { // a beam on the first bug, getting hotter, then a vent
      const c = t % 3.4, on = c < 2.4, b = bugs[0];
      if (on) { const k = Math.min(1, c / 1.4), fl = 0.8 + 0.2 * Math.random(); g.strokeStyle = 'rgba(255,90,40,' + 0.4 * fl + ')'; g.lineWidth = 6 + 4 * k; g.beginPath(); g.moveTo(X0, my); g.lineTo(b.x - 8, b.y); g.stroke(); g.strokeStyle = 'rgba(255,' + (170 + 70 * k | 0) + ',' + (90 + 140 * k | 0) + ',' + fl + ')'; g.lineWidth = 2; g.stroke(); if (Math.random() < dt * 10) hit(b, 1); b.burn = 0.2; }
      else for (let i = 0; i < 2; i++) { g.fillStyle = 'rgba(220,220,230,.25)'; g.beginPath(); g.arc(X0 + 8 + Math.random() * 10, my - 6 - Math.random() * 14, 3 + Math.random() * 3, 0, TAU); g.fill(); }
      g.fillStyle = c < 2.4 ? 'rgba(255,' + (200 - 150 * c / 2.4 | 0) + ',60,.7)' : 'rgba(255,140,70,.5)'; g.fillRect(X0 - 6, my + 18, 30 * (on ? c / 2.4 : 1 - (c - 2.4)), 3);
    } else { // tube: one rocket at the brute; autocannon: five flak shells, then a clip goes in
      const per = id === 'tube' ? 2.2 : 0.32, n = id === 'tube' ? 1 : 5, cyc = id === 'tube' ? 2.2 : 5 * 0.32 + 1.3, c = t % cyc, k = Math.floor(c / per);
      if (k < n && Math.floor((c - dt) / per) !== k || (c < dt)) { shots.push({ x: X0, y: my, tx: bugs[1].x, ty: bugs[1].y + (Math.random() - 0.5) * 8 }); fx.push({ flash: 1, t: 0.06 }); if (id === 'tube') fx.push({ tube: 1, t: 0.8 }); }
      if (id === 'acannon' && c > 5 * 0.32) { g.fillStyle = 'rgba(255,210,60,.7)'; g.fillRect(X0 - 6, my + 18, 30 * (c - 1.6) / 1.3, 3); }
    }
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.x += (id === 'tube' ? 480 : 900) * dt; g.fillStyle = id === 'tube' ? '#ffb070' : '#ffd890'; g.beginPath(); g.arc(s.x, s.y, id === 'tube' ? 3.5 : 2.5, 0, TAU); g.fill(); if (s.x >= s.tx - 14) { fx.push({ boom: 1, x: s.x, y: s.ty, r: id === 'tube' ? 30 : 14, t: 0.35 }); for (const b of bugs) if (Math.abs(b.x - s.x) < (id === 'tube' ? 40 : 22)) hit(b, id === 'tube' ? 10 : 4); shots.splice(i, 1); } }
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t -= dt; if (f.t <= 0) { fx.splice(i, 1); continue; }
      if (f.flash) { g.fillStyle = 'rgba(255,220,140,.8)'; g.beginPath(); g.arc(X0, my, 6, 0, TAU); g.fill(); }
      else if (f.boom) { g.fillStyle = 'rgba(255,150,60,' + f.t * 2 + ')'; g.beginPath(); g.arc(f.x, f.y, f.r * (1 - f.t), 0, TAU); g.fill(); }
      else if (f.tube) { g.globalCompositeOperation = 'source-over'; const q = 0.8 - f.t; g.save(); g.translate(X0 + 4 - q * 30, my + q * 40 - 60 * q * (0.8 - q)); g.rotate(q * 8); g.fillStyle = '#5e6c44'; g.fillRect(-10, -2.5, 20, 5); g.restore(); g.globalCompositeOperation = 'lighter'; }
    }
    g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* ---------- icons (merged into ICON and WSIL by 10-hud) ---------- */
const W2_ICON = {
  ccannon: '<g transform="translate(24 24) scale(1.1) translate(-24 -24)"><g transform="rotate(-32 24 24)"><path d="M2 20h24v10H2zM26 22h15v6H26z"/><path d="M8 30h6l-2 8H6z"/><path class="h" d="M28 18h3v14h-3zM34 18h3v14h-3z"/></g></g><path class="h" d="M41 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/><path d="M41 7.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/>',
  tube: '<g transform="rotate(-38 24 24)"><path d="M1 13h40v9H1zM1 27h40v9H1z"/><path class="h" d="M41 14h5v7h-5zM41 28h5v7h-5z"/><path class="h" d="M28 13h2.5v9H28zM28 27h2.5v9H28z"/></g>',
  acannon: '<g transform="translate(24 24) scale(1.1) translate(-24 -24)"><g transform="rotate(-30 24 24)"><path d="M2 19h24v10H2zM26 21.5h13v5H26zM38 19h6v10h-6z"/><path d="M8 29h6l-2 8H6z"/><path class="h" d="M12 10h12v9H12z"/><path d="M14 8h2v4h-2zM17.5 8h2v4h-2zM21 8h2v4h-2z"/></g></g>',
  beam: '<g transform="translate(24 24) scale(1.1) translate(-24 -24)"><g transform="rotate(-30 24 24)"><path d="M2 20h22v9H2zM24 21.5h5v6h-5z"/><path d="M8 29h6l-2 8H6z"/><path d="M8 14h2.5v6H8zM12.5 14H15v6h-2.5zM17 14h2.5v6H17z"/><path class="h" d="M30 23h17v3H30z"/></g></g><path class="h" d="M42 5l2 4 4 1-4 2-2 4-2-4-4-2 4-1z"/>',
};
const W2_WSIL = {
  ccannon: '<path d="M1 6h30v8H1zM31 7.5h22v5H31zM8 14h6l-2 6H6z"/><path d="M34 4.5h2v11h-2zM39 4.5h2v11h-2zM44 4.5h2v11h-2z"/><circle cx="58" cy="10" r="4"/>',
  tube: '<path d="M1 5h56v9H1zM57 6h6v7h-6zM14 14h5v6h-5zM28 14h4v4h-4zM18 2h7v3h-7z"/>',
  acannon: '<path d="M1 6h30v8H1zM31 8h24v4H31zM54 6h8v8h-8zM8 14h6l-2 6H6zM14 1h9v5h-9z"/>',
  beam: '<path d="M1 6h32v7H1zM33 7.5h10v4H33zM8 13h6l-2 6H6zM12 2h2v4h-2zM16 2h2v4h-2zM20 2h2v4h-2zM24 2h2v4h-2z"/><path d="M45 9h18v1.5H45z"/>',
};
