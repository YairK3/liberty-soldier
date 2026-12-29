'use strict';
/* Gear pack `primaries` (docs/gear-kit.md): three primary weapons. Menus are in 13-primaries.js, models in tools/bake/p25/g-primaries.js.
   needle   NR-6 Tally    normal trigger. Every dart that hits stays in the enemy (a.gpD = angles relative to its heading). R sets off all of
                          them, GPR.MAX in one enemy go off by themselves. gprBoom(n) = damage of n darts: grows faster than n.
   boltgun  XB-1 Quietus  own trigger (gprBolt). One silent bolt, short reload. Pins small enemies (a.stun). Bolts that end on the ground or in a
                          corpse lie in GPR.bolts until picked up; the ones in a living enemy are counted in a.gpB and drop when it dies.
   ember    HC-4 Ember    own trigger (gprEmber). No magazines: w.heat 0..1 rises per shot and with it the damage; at 1 it locks for def.lock s
                          (w.over). R vents (p.reloadT, heat falls along with it, w.vent = the heat it began at); from GPR.FLARE up the vent throws a cone of fire.
   Flags on WEAPONS read elsewhere: noAtt (04g attFits: parts this gun can't take), stand (07f sol2Gun: which painted gun stands in top-down),
   cross (09-render drawCrosshair). */
const GPR = {
  MAX: 8, LIFE: 15, BASE: 7, POW: 1.5, SPL: 0.35, SELF: 0.45, // darts
  PIN: 1.5, PICK: 24, KEEP: 40,                                // bolts: pin time, pick-up reach, most on the ground
  FLARE: 0.8, HOT: 0.75, REST: 0.45,                           // carbine: vent that burns, pen 2 from here, pause before it cools
  tag: [], q: [], pop: false, bolts: [], calm: 0, say: 0,
};
GEAR.sets.push('g-primaries');
GEAR.sheets.push(() => (SAVE.primary === 'boltgun' ? ['prim-bolt'] : []));

Object.assign(WEAPONS, {
  needle: { name: 'NR-6 Tally', short: 'TALLY', flags: 'Darts stay in the target. R sets them off, 8 go off alone', mag: 32, mags: 6, maxMags: 8, recoil: 1, rate: 0.1, dmg: 6, spread: 0.045, speed: 1050, reload: 1.9, range: 600, sound: 'mpistol', color: '#ffd27a', pen: 1, noise: 280,
    stand: 'smg', noAtt: [], shot(b) { b.g = GPR_DART; }, hud: gprNeedleHud },
  boltgun: { name: 'XB-1 Quietus', short: 'QUIETUS', flags: 'Silent. Pins small enemies. Bolts can be picked up again', mag: 1, mags: 13, maxMags: 17, recoil: 3, rate: 0.25, dmg: 190, spread: 0.008, speed: 1150, reload: 1.25, range: 720, sound: 'throw', color: '#e8e2c8', pen: 2, noise: 60,
    stand: 'dmr', noAtt: ['brake', 'hush', 'hider', 'quick', 'drum'], gear: gprBolt, hud: gprBoltHud },
  ember: { name: 'HC-4 Ember', short: 'EMBER', flags: 'No magazines. Hotter hits harder, too hot locks it. R vents', mag: 28, mags: 1, maxMags: 1, inf: true, recoil: 2, rate: 0.11, dmg: 24, lo: 14, hi: 35, heat: 0.036, cool: 0.28, lock: 3.4, spread: 0.05, speed: 1000, reload: 1.7, range: 560, sound: 'rovergun', color: '#ff9a3a', pen: 1, noise: 380,
    stand: 'rifle', noAtt: ['hush', 'quick', 'drum'], gear: gprEmber, gearReload: gprVent, hud: gprEmberHud, cross: gprEmberCross },
});
PRIMARIES.push('needle', 'boltgun', 'ember');
Object.assign(PRIMARY_DESC, { needle: 'Sticking darts · R sets them off', boltgun: 'Silent · pins small enemies · reusable bolts', ember: 'No magazines · hotter hits harder' });
Object.assign(UNLOCK_COST, { needle: { c: 22, r: 1 }, boltgun: { c: 20, r: 1 }, ember: { c: 28, r: 2 } });

gearOn('reset', () => { GPR.tag.length = GPR.q.length = GPR.bolts.length = 0; GPR.pop = false; GPR.calm = 0; });

/* ---------- Tally: darts ---------- */
function gprBoom(n) { return GPR.BASE * Math.pow(n, GPR.POW); }
function gprReach(a, n) { return a.r + 20 + n * 2.5; } // splash of n darts going off in a
const GPR_DART = { hit(b, a) {
  if (a.hp <= 0) return;
  const D = a.gpD && a.gpEnd > G.t ? a.gpD : (a.gpD = []);
  if (D.q || D.length >= GPR.MAX) return; // about to go off
  D.push(Math.atan2(b.y - a.y, b.x - a.x) - a.ang); a.gpEnd = G.t + GPR.LIFE;
  if (!GPR.tag.includes(a)) GPR.tag.push(a);
  if (D.length >= GPR.MAX) { D.q = true; GPR.q.push({ a, D, t: 0.12 }); AU.play('beep', 0, a.x, a.y); }
} };
function gprTagged() { let n = 0; for (const a of GPR.tag) if (a.hp > 0 && a.gpD) n += a.gpD.length; return n; }
function gprHeld(id) { const p = G.player, w = p && !p.dead && !p.mech && !p.car && !p.emp && p.weapons[p.cur]; return w && w.id === id ? w : null; }
gearOn('key', code => { // R pops while darts are out, also in the middle of a reload, a sprint or a dive; else it reloads
  if (code !== 'KeyR' || !gprHeld('needle') || G.player.dropT > 0 || !gprTagged()) return false;
  GPR.pop = true; return true;
});
function gprPop(o) {
  const a = o.a, D = o.D, n = D.length, p = G.player; if (!n) return;
  let cx = 0, cy = 0; for (const v of D) { cx += Math.cos(v + a.ang); cy += Math.sin(v + a.ang); }
  const l = Math.hypot(cx, cy) || 1, x = a.x + cx / l * a.r * 0.6, y = a.y + cy / l * a.r * 0.6, R = gprReach(a, n), dmg = gprBoom(n);
  a.gpD = null;
  fx2Kind('a'); blastFx(x, y, 16 + n * 4); AU.play(n >= 5 ? 'boom' : 'cluster', 0, x, y); recordNoise(180 + n * 25, a);
  const near = [];
  if (!a.colo) { queryAliens(a.x, a.y, R + ALIEN_REACH); for (let i = 0; i < nearN; i++) { const e = G.aliens[NEAR[i]]; if (e !== a && e.hp > 0 && !e.colo && !e.under && !(e.emerge > 0) && d2(e.x, e.y, a.x, a.y) < (R + e.r) * (R + e.r)) near.push(e); } }
  if (a.hp > 0) { // the side the darts sit on counts, so darts in the back count as a hit from behind
    G.attB = true; const k = damageAlien(a, dmg, -cx / l * 260, -cy / l * 260, false, 3); G.attB = false;
    G.hitMark.t = 0.18; G.hitMark.kill = a.hp <= 0; G.hitMark.kind = k;
  }
  for (const e of near) { const dx = e.x - a.x, dy = e.y - a.y, d = Math.hypot(dx, dy) || 1; G.attB = true; damageAlien(e, dmg * GPR.SPL, dx / d * 160, dy / d * 160, false, 2); G.attB = false; }
  const pd = Math.hypot(p.x - a.x, p.y - a.y);
  if (!p.dead && p.dropT <= 0 && p.jumpT <= 0 && pd < R + p.r) hurtPlayer(dmg * GPR.SELF, false, a.x, a.y, 'your own darts');
}
gearOn('tick', dt => {
  const T = GPR.tag;
  for (let i = T.length - 1; i >= 0; i--) { const a = T[i]; if (a.hp <= 0 || !a.gpD || (a.gpEnd <= G.t && !a.gpD.q)) { if (!(a.gpD && a.gpD.q)) a.gpD = null; T[i] = T[T.length - 1]; T.pop(); } }
  if (GPR.pop) { // one press, all of them: a ripple from the nearest out
    GPR.pop = false; const p = G.player, L = T.filter(a => !a.gpD.q).sort((a, b) => d2(a.x, a.y, p.x, p.y) - d2(b.x, b.y, p.x, p.y));
    L.forEach((a, i) => { a.gpD.q = true; GPR.q.push({ a, D: a.gpD, t: Math.min(0.3, i * 0.035) }); }); if (L.length) AU.play('chargetick');
  }
  for (let i = 0; i < GPR.q.length; i++) { const o = GPR.q[i]; if ((o.t -= dt) <= 0) { GPR.q.splice(i--, 1); gprPop(o); } }
});
function gprNeedleHud(p, w, d) {
  const rel = p.reloadT > 0, n = gprTagged(), low = w.ammo <= d.mag * 0.25;
  HUD.set('roundTxt', 'html', rel ? '<span class="rl">RELOADING</span>' : '<b class="' + (w.ammo === 0 ? 'empty' : low ? 'lowa' : '') + '">' + w.ammo + '</b><small>/' + d.mag + '</small>');
  let m = ''; for (let i = 0; i < w.mags; i++) m += '<i class="on"></i>';
  HUD.set('magPips', 'html', n ? '<span class="w2s hot">R: SET OFF ' + n + '</span><em class="w2n">' + w.mags + ' MAGS</em>' : m || '<span class="noammo">NO SPARE MAGS</span>');
  HUD.set('ammoFill', 'width', ((rel ? 1 - p.reloadT / p.reloadMax : w.ammo / d.mag) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', 'w-bar' + (rel ? ' rel' : low ? ' low' : ''));
}

/* ---------- Quietus: bolts ---------- */
function gprTrig(p, d, held) { return mouse.down && !mouse.consumed && !(held && !d.oneHand) && !G.menu.ready && !G.menu.open && !p.sprint; }
function gprShoot(p, w, d, dmg, pen) { // one round from the muzzle, with everything every gun does
  const c = Math.cos(p.ang), s = Math.sin(p.ang), arm = injured('arm');
  const b = fireBullet(p.x + c * 20, p.y + s * 20, p.ang + (Math.random() - 0.5) * d.spread * (arm ? INJ.armSpread : 1) * gearMul('spread', p, w), d.speed, dmg, 0, d.range / d.speed, null, d.color);
  if (b) { b.pen = pen; b.pb = 16; b.att = p.cur === 0; b.loud = !gunSuppressed(d); }
  G.shots++; G.shake = Math.max(G.shake, 1.5); G.kick.x -= c * d.recoil; G.kick.y -= s * d.recoil; G.bloom = Math.min(arm ? 20 : 14, G.bloom + d.recoil * (arm ? 1.6 : 0.9) + (arm ? 1.5 : 0));
  p.vx -= c * 8; p.vy -= s * 8; p.fireT = d.rate; AU.play(d.sound);
  return b;
}
function gprBolt(p, w, d, dt, held) {
  p.fireT -= dt;
  if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { p.reloadT = 0; w.ammo = d.mag; w.mags--; AU.play('acbolt'); } return; }
  if (p.fireT > 0) return;
  if (w.ammo > 0) {
    if (!gprTrig(p, d, held)) return;
    w.ammo = 0; const b = gprShoot(p, w, d, d.dmg, d.pen);
    if (b) { b.loud = false; b.g = GPR_BOLT; }
    AU.play('acclip'); recordNoise(d.noise, p); // heard close by only, no flash (04i)
  } else if (w.mags > 0) startReload();
  else if (gprTrig(p, d, held)) { AU.play('empty'); p.fireT = 0.3; msg('Out of bolts: pick some up'); swapWeapon(p.weapons[1] && p.weapons[1].ammo + p.weapons[1].mags > 0 ? 1 : 2); }
}
const GPR_BOLT = {
  dark: true, // no tracer, no glow
  end(b, a) { if (!a && !b.wall && b.life <= 0) { gprStick(b.x, b.y, Math.atan2(b.vy, b.vx)); return true; } return false; }, // spent in the open: it sticks in the ground. Against rock it breaks
  hit(b, a, kind) {
    const an = Math.atan2(b.vy, b.vx);
    if (kind === 'bounce' || a.colo || a.hp <= 0) { const o = a.hp <= 0 ? 0 : a.r + 8; gprStick(a.x - Math.cos(an) * o, a.y - Math.sin(an) * o, an); return; }
    (a.gpB || (a.gpB = [])).push(an - a.ang);
    if (gprPins(a)) { a.stun = Math.max(a.stun || 0, GPR.PIN); a.vx = a.vy = 0; a.gpPin = G.t + GPR.PIN; AU.play('stagger', 0, a.x, a.y); }
  },
  draw(b) {
    const l = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / l, uy = b.vy / l, x = b.x, y = b.y, tr = Math.min(60, (b.max - b.life) * l);
    ctx.lineCap = 'butt'; ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(232,226,200,.22)'; ctx.beginPath(); ctx.moveTo(x - ux * 16, y - uy * 16); ctx.lineTo(x - ux * (16 + tr), y - uy * (16 + tr)); ctx.stroke();
    gprShaft(x - ux * 18, y - uy * 18, x, y, 1);
  },
};
function gprPins(a) { return !a.d.hvy && !a.d.fly && !a.d.under && a.r <= 16 && !a.big && !a.alpha && !a.colo && a.type !== 'titan'; }
function gprShaft(x0, y0, x1, y1, al) { // a bolt from its vanes to its point
  const dx = x1 - x0, dy = y1 - y0; ctx.globalAlpha = al; ctx.lineCap = 'butt';
  ctx.strokeStyle = '#15171a'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = '#aeb4b8'; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * 0.24, y0 + dy * 0.24); ctx.stroke(); ctx.globalAlpha = 1;
}
function gprStick(x, y, ang) {
  const L = GPR.bolts; if (L.length >= GPR.KEEP) L.shift();
  L.push({ x, y, ang, t: G.t });
}
gearOn('kill', a => { if (a.gpB) { for (const v of a.gpB) gprStick(a.x + rand(-1, 1) * a.r * 0.5, a.y + rand(-1, 1) * a.r * 0.5, v + a.ang); a.gpB = null; } });
gearOn('tick', () => { // walk over a bolt to take it back, whatever is in hand
  const p = G.player, L = GPR.bolts, w = p.weapons[0]; if (!L.length || p.dead || p.dropT > 0 || p.mech || p.car || w.id !== 'boltgun') return;
  for (let i = L.length - 1; i >= 0 && w.mags < w.def.maxMags; i--) if (G.t - L[i].t > 0.25 && d2(L[i].x, L[i].y, p.x, p.y) < GPR.PICK * GPR.PICK) { L.splice(i, 1); w.mags++; AU.play('pickup'); }
});
function gprBoltHud(p, w, d) {
  const n = w.ammo + w.mags, rel = p.reloadT > 0, g = GPR.bolts.length;
  HUD.set('roundTxt', 'html', '<b class="' + (n === 0 ? 'empty' : n <= 3 ? 'lowa' : '') + '">' + n + '</b><small> BOLTS</small>');
  HUD.set('magPips', 'html', rel ? '<span class="w2s">DRAWING</span>' : g ? '<em class="w2n">' + g + ' TO PICK UP</em>' : n === 0 ? '<span class="noammo">NO BOLTS LEFT</span>' : '<span class="w2s ok">LOADED</span>');
  HUD.set('ammoFill', 'width', ((rel ? 1 - p.reloadT / p.reloadMax : w.ammo) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', 'w-bar' + (rel ? ' rel' : n <= 3 ? ' low' : ''));
}

/* ---------- Ember: heat ---------- */
function gprHeatDmg(d, h) { return (d.lo + (d.hi - d.lo) * clamp(h, 0, 1)) * d.dmg / WEAPONS.ember.dmg; }
function gprEmber(p, w, d, dt, held) {
  p.fireT -= dt; if (p.reloadT > 0) { p.reloadT = Math.max(0, p.reloadT - dt); return; } // the vent itself: gprEmberTick
  if (!gprTrig(p, d, held) || p.fireT > 0) return;
  if (w.over > 0) { AU.play('empty'); p.fireT = 0.35; return; }
  const h = w.heat || 0, hot = h >= GPR.HOT, b = gprShoot(p, w, d, gprHeatDmg(d, h), hot ? 2 : 1), mx = p.x + Math.cos(p.ang) * 20, my = p.y + Math.sin(p.ang) * 20;
  if (b) b.color = hot ? '#fff0b0' : h > 0.4 ? '#ffb04a' : '#ff7a3a';
  muzzleFx(mx, my, p.ang, hot, null, 'c'); if (!fx2On()) addLight(mx, my, 150 + 80 * h, '255,150,70', 0.06, 1.2);
  recordShot(d.noise * (hasModule('scramblers', 3) ? 0.7 : 1), p, d);
  w.heat = h + d.heat; w.calm = 0;
  if (h < GPR.HOT && w.heat >= GPR.HOT) AU.play('beep');
  if (w.heat >= 1) { w.heat = 1; w.over = d.lock; AU.play('overheat'); for (let i = 0; i < 8; i++) gprSmoke(p, 1); }
}
function gprSmoke(p, k) { const q = part(p.x + Math.cos(p.ang) * rand(8, 24), p.y + Math.sin(p.ang) * rand(8, 24), rand(-16, 16), -rand(14, 40), 0.9, 4, 'rgba(200,195,190,' + 0.4 * k + ')', 0.95, 12); q.kind = 3; }
function gprVent(p, w) { // R. Always takes over: there is nothing to reload
  if (p.reloadT > 0 || p.dead || w.over > 0 || (w.heat || 0) < 0.08) return true;
  const d = w.def, h = w.heat; w.vent = h; if (G.tut) G.tut.reloaded = true;
  p.reloadT = p.reloadMax = d.reload * (0.4 + 0.6 * h) * (armourHas('hands') ? 0.75 : 1) * gearMul('reload', p, w) * (injured('arm') ? INJ.armReload : 1);
  AU.play('vent'); for (let i = 0; i < 4 + h * 6; i++) gprSmoke(p, 0.5 + h * 0.5);
  if (h >= GPR.FLARE) {
    for (let i = 0; i < 18; i++) { const b = fireBullet(p.x + Math.cos(p.ang) * 16, p.y + Math.sin(p.ang) * 16, p.ang + (i / 17 - 0.5) * 1.1 + rand(-0.05, 0.05), rand(330, 460), 6, 0, 0.3, null, '#ff9a3a'); if (b) { b.flame = b.inc = true; b.pen = null; b.pb = 12; b.loud = false; b.att = p.cur === 0; b.src = 'your own fire'; } }
    AU.play('flameon'); addLight(p.x + Math.cos(p.ang) * 50, p.y + Math.sin(p.ang) * 50, 260, '255,150,60', 0.3, 1.4); G.shake = Math.max(G.shake, 3); recordShot(d.noise, p, d);
  }
  return true;
}
gearOn('tick', dt => { // heat runs on in the holster too
  const p = G.player, w = p.weapons[0]; if (!w || w.id !== 'ember') return; const d = w.def, held = p.cur === 0;
  if (w.vent) {
    if (!held) w.vent = 0; // swapped away: it keeps what is left
    else if (p.reloadT > 0) w.heat = w.vent * p.reloadT / p.reloadMax;
    else { w.heat = w.vent = 0; w.ammo = d.mag; AU.play('ready'); }
  } else if (w.over > 0) { w.over -= dt; w.heat = Math.max(0, w.over / d.lock); if (w.over <= 0) { w.over = w.heat = 0; AU.play('ready'); } if (held && Math.random() < dt * 14) gprSmoke(p, 0.8); }
  else if (w.heat > 0) { w.calm = (w.calm || 0) + dt; if (w.calm > GPR.REST) w.heat = Math.max(0, w.heat - d.cool * dt); if (held && w.heat > 0.6 && Math.random() < dt * 8 * w.heat) gprSmoke(p, 0.4); }
});
function gprHeatState(p, w) { const h = w.heat || 0; return w.over > 0 ? ['OVERHEATED ' + Math.ceil(w.over) + 's', '#ff5a4a'] : w.vent ? ['VENTING', '#ffd23c'] : h >= GPR.FLARE ? ['R: FIRE VENT', '#ff5a4a'] : h >= GPR.HOT ? ['HOT', '#ff8a4a'] : null; }
function gprEmberHud(p, w, d) {
  const h = w.heat || 0, s = gprHeatState(p, w);
  HUD.set('roundTxt', 'html', w.over > 0 ? '<span class="w2s ov">' + s[0] + '</span>' : w.vent ? '<span class="rl">VENTING</span>' : '<b class="' + (h >= GPR.HOT ? 'empty' : h > 0.45 ? 'lowa' : '') + '">' + Math.round(h * 100) + '</b><small>% HEAT</small>');
  HUD.set('magPips', 'html', '<em class="w2n">' + (h >= GPR.FLARE && !w.over && !w.vent ? 'R: FIRE VENT' : 'DAMAGE ' + Math.round(gprHeatDmg(d, h))) + '</em>');
  HUD.set('ammoFill', 'width', (h * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', 'w-bar' + (w.over > 0 ? ' w2ov' : w.vent ? ' rel' : ' w2heat'));
}
function gprEmberCross(x, y, bl, p, w) { // heat arc round the crosshair, a tick where the vent starts to burn
  const R = 22 + bl, a0 = Math.PI * 0.38, span = Math.PI * 0.76, h = w.heat || 0, s = gprHeatState(p, w), t = a0 - span * GPR.FLARE;
  ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, a0 - span, a0); ctx.stroke();
  if (h > 0) { ctx.strokeStyle = w.vent ? '#ffd23c' : h >= GPR.HOT ? '#ff5a4a' : h > 0.45 ? '#ffb04a' : 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, R, a0, a0 - span * h, true); ctx.stroke(); }
  ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(t) * (R - 4), y + Math.sin(t) * (R - 4)); ctx.lineTo(x + Math.cos(t) * (R + 4), y + Math.sin(t) * (R + 4)); ctx.stroke();
  if (s) { ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(s[0], x, y + 40 + bl); ctx.fillStyle = s[1]; ctx.fillText(s[0], x, y + 40 + bl); }
  return true;
}

/* ---------- drawing ---------- */
function gprGround(q) { // a bolt standing in the ground
  if (V25.on && pl25Hook(gprGround25, q)) return;
  const c = Math.cos(q.ang), s = Math.sin(q.ang); ctx.save(); ctx.translate(q.x, q.y);
  ctx.globalAlpha = 0.35; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-c * 11 + 5, -s * 11 + 6); ctx.stroke();
  gprShaft(-c * 14, -s * 14, 0, 0, 1); ctx.restore();
}
function gprGround25(q) { if (!pl25Ok('prim-bolt')) return false; pl25Begin(q.x, q.y, 0); pl25Cell('prim-bolt', pl25Yaw(q.ang, 16), 0, 0, 0, null, 1.35); pl25End(); }
if (typeof window !== 'undefined') window.gprGround = gprGround;
let GPR_SH = false;
gearOn('ground', vis => {
  if (!GPR_SH) { GPR_SH = true; pl25Shadows('gprGround'); }
  for (const q of GPR.bolts) if (vis(q.x, q.y, 40)) v25Put(gprGround, q);
});
function gprBodyZ(a) { return V25.on ? v25Lift(v25Z(a) + (a.h || 0) + Math.min(60, a.r * 0.8)) : -(a.h || 0); }
gearOn('air', vis => {
  const p = G.player, on = G.t * 5 % 1 < 0.5;
  for (const a of GPR.tag) { // darts sticking out, each with a lamp
    const D = a.gpD; if (!D || a.hp <= 0 || a.under || !vis(a.x, a.y, a.r + 30)) continue; const lz = gprBodyZ(a);
    for (let i = 0; i < D.length; i++) {
      const v = D[i] + a.ang, c = Math.cos(v), s = Math.sin(v), up = V25.on ? (i * 7 % 5 - 2) * a.r * 0.12 : 0; if (V25.on && s < -0.45) continue; // on the far side
      const x = a.x + c * a.r * 0.72, y = a.y + s * a.r * 0.72 + lz + up, x1 = x + c * 9, y1 = y + s * 9 - (V25.on ? 3 : 0);
      ctx.lineCap = 'round'; ctx.strokeStyle = '#101418'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = '#4fb0a8'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = D.q ? '#fff' : on ? '#ff5a3a' : '#ffb02a'; ctx.beginPath(); ctx.arc(x1, y1, D.q ? 3 : 2.1, 0, TAU); ctx.fill();
    }
  }
  if (p.weapons[0] && p.weapons[0].id === 'boltgun') for (const a of G.aliens) { // bolts in living enemies, a ring while pinned
    if (!a.gpB || a.hp <= 0 || a.under || !vis(a.x, a.y, a.r + 30)) continue; const lz = gprBodyZ(a);
    for (const u of a.gpB) { const v = u + a.ang, c = Math.cos(v), s = Math.sin(v); gprShaft(a.x - c * (a.r * 0.6 + 14), a.y - s * (a.r * 0.6 + 14) + lz, a.x - c * a.r * 0.5, a.y - s * a.r * 0.5 + lz, 1); }
    if (a.gpPin > G.t) { ctx.strokeStyle = 'rgba(255,210,60,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y + v25Lift(groundZ(a.x, a.y)), a.r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * (a.gpPin - G.t) / GPR.PIN); ctx.stroke(); }
  }
  const w = gprHeld('ember'), h = w ? w.heat || 0 : 0;
  if (h > 0.25 && p.dropT <= 0) { // the barrel glows
    const m = gprMuz(p), r = 10 + 14 * h; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (h - 0.25) * 0.9 * (w.over > 0 ? 0.75 + 0.25 * Math.sin(G.t * 20) : 1);
    ctx.drawImage(lightSprite('255,110,40'), m.x - r, m.y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
});
const GPR_M = { x: 0, y: 0 };
function gprMuz(p) { // middle of the barrel as drawn
  if (V25.on && PL25.ready) { const m = pl25Muzzle(p); GPR_M.x = m.x - Math.cos(p.ang) * 9; GPR_M.y = m.y - Math.sin(p.ang) * 9 + v25Lift(groundZ(p.x, p.y) + m.z); }
  else { GPR_M.x = p.x + Math.cos(p.ang) * 27 - Math.sin(p.ang) * 5; GPR_M.y = p.y + Math.sin(p.ang) * 27 + Math.cos(p.ang) * 5; }
  return GPR_M;
}
gearOn('lights', (L, E, vis) => {
  for (const a of GPR.tag) if (a.gpD && a.hp > 0 && !a.under && vis(a.x, a.y, 40)) { const n = a.gpD.length; E(a.x, a.y + gprBodyZ(a), 8 + n * 2, a.gpD.q ? '255,230,190' : '255,120,50', 0.25 + n * 0.06); }
  const w = gprHeld('ember'), h = w ? w.heat || 0 : 0; if (h > 0.25) { const p = G.player, m = gprMuz(p); L(p.x + Math.cos(p.ang) * 30, p.y + Math.sin(p.ang) * 30, 40 + 70 * h, '255,130,60', 0.5 * h); E(m.x, m.y, 8 + 12 * h, '255,120,40', 0.7 * h); }
});
gearOn('screen', p => {
  if (!p) return;
  for (const a of GPR.tag) { // a pip per dart over the enemy; red with a border while you stand in its splash
    const D = a.gpD; if (!D || a.hp <= 0 || a.under) continue; const n = D.length, R = gprReach(a, n) + p.r, risk = d2(a.x, a.y, p.x, p.y) < R * R;
    const x = w2sx(a.x), y = w2sy(a.y, v25Z(a) + (a.h || 0) + (V25.on ? a.r * 2 : 0)) - (V25.on ? 14 : (a.r + 16 + (a.h || 0)) * SCALE); if (x < -40 || y < -20 || x > VW + 40 || y > VH + 20) continue;
    const x0 = x - GPR.MAX * 2.5; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x0 - 2, y - 2, GPR.MAX * 5 + 3, 8);
    for (let i = 0; i < GPR.MAX; i++) { ctx.fillStyle = i < n ? risk ? '#ff5a4a' : '#ffd23c' : 'rgba(255,255,255,.18)'; ctx.fillRect(x0 + i * 5, y, 4, 4); }
    if (risk) { ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1; ctx.strokeRect(x0 - 2.5, y - 2.5, GPR.MAX * 5 + 4, 9); }
  }
  if (p.weapons[0] && p.weapons[0].id === 'boltgun') { ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 2;
    for (const q of GPR.bolts) { const D = d2(q.x, q.y, p.x, p.y); if (D > 520 * 520) continue; const x = w2sx(q.x), y = w2sy(q.y, groundZ(q.x, q.y)) - 24 * SCALE - Math.sin(G.t * 3 + q.x) * 2; // a small arrow over each
      ctx.beginPath(); ctx.moveTo(x - 4, y - 5); ctx.lineTo(x + 4, y - 5); ctx.lineTo(x, y + 1); ctx.closePath(); ctx.stroke(); ctx.fill(); } }
});
