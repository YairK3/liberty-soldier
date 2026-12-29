'use strict';
/* Gear pack: support. Three support weapons (rules, numbers and drawing; menus are in 13-support.js, art in tools/bake/p25/g-support.js).
     harpoon  TL-3 Tether     a barbed harpoon on a cable. A small enemy is winched to your feet and lies there stunned; a heavy is slowed and
                              kept from charging while the cable holds; keep the trigger down to winch yourself to a heavy or a rock.
     disc     RD-7 Skipjack   a saw disc that cuts through small enemies, bounces off rocks, cliffs and heavies (harder each time), then comes back.
                              Face it to catch it (the round goes back in the stack); turn your back and it cuts you.
     cryo     CS-2 Hoarfrost  a cold sprayer: small enemies slow down and freeze solid, a heavy blow shatters them; heavies slow down and their
                              armour counts one lower; it puts out fires and leaves slippery ice.
   State: SPK. SPK.rope = the cable in use, SPK.out / SPK.lost = discs in the air / on the ground, SPK.cold = enemies with frost on them,
   SPK.ice = ice on the ground, SPK.shards = flying bits of ice. Frost lives on the enemy: a.supF 0..1, a.supIce = seconds left frozen,
   a.supBrit = seconds of brittle armour. Damage hooks never query: a shattered enemy goes into SPK.pops and tick() throws the shards. */
const SUP_ROPE = { hold: 6, bossHold: 3, slow: 0.25, bossSlow: 0.6, small: 25, pull: 620, reel: 430, max: 540, lay: 1.3 };
const SUP_DISC = { bounces: 5, grow: 1.15, back: 1.7, self: 15, arc: 1.15, nudge: 0.6, lie: 30 };
const SUP_COLD = { half: 0.27, dps: 45, build: 0.095, big: 0.06, fade: 0.28, ice: 3.6, brit: 4.5, shatter: 180, shR: 90, shDmg: 45, patchR: 46, patchT: 9, patches: 24 };
const SPK = { rope: null, out: [], lost: [], cold: [], ice: [], pops: [], shards: [], spray: 0, patchT: 0, pvx: 0, pvy: 0, art: null, hint: '', stm: 0, sn: 0 };

Object.assign(WEAPONS, {
  harpoon: { name: 'TL-3 Tether', short: 'TETHER', gear: supHarpoon, gearReload: supRopeR, hud: supRopeHud, recoil: 6, mag: 1, mags: 10, maxMags: 12, rate: 0.3, dmg: 140, spread: 0, speed: 1150, reload: 1.2, range: 470, sound: 'tube',
    color: '#ffb35a', pen: 4, long: 27, gh: 5, flags: 'Winches small enemies in and holds heavies. Hold fire to pull yourself to a heavy or a rock' },
  disc: { name: 'RD-7 Skipjack', short: 'SKIPJACK', shot: supDiscShot, heavy: true, recoil: 5, mag: 6, mags: 3, maxMags: 4, rate: 0.75, dmg: 110, spread: 0.01, speed: 620, reload: 2.6, range: 1050, sound: 'gl',
    color: '#ffc25a', pen: 3, long: 26, gh: 9, flags: 'Bounces up to 5 times, +15% damage each. Face the disc to catch it' },
  cryo: { name: 'CS-2 Hoarfrost', short: 'HOARFROST', gear: supCryo, hud: supCryoHud, recoil: 0, mag: 70, mags: 3, maxMags: 4, rate: 0.1, dmg: 4.5, spread: 0.27, speed: 430, reload: 2.6, range: 270, sound: 'gas',
    color: '#9fdcff', pen: null, long: 26, gh: 6, flags: 'Freezes small enemies, slows heavies and makes their armour brittle. A heavy blow shatters what is frozen' },
});
Object.assign(GUN_TUNE, { harpoon: { brass: false, back: 6, rise: 0.1, w: 11, share: 0.6, push: 60 }, disc: { brass: false, back: 5, rise: 0.12, w: 13, share: 0.5 }, cryo: { brass: false, back: 0.8, turn: 0.01, rise: 0.01, push: 1, shake: 0.5 } }); // how they kick (04n-gun)
gearCallins([
  { id: 'harpoon', name: 'Tether', code: 'DRLLU', cd: 110, delay: 1.5, kind: 'pod', pod: 'harpoon', icon: 'harpoon', cat: 'weapon', tint: '#4fc3ff', desc: 'Harpoon on a cable. Winches small enemies to your feet, holds a heavy for 6 s. Hold fire to pull yourself to a rock or a heavy.' },
  { id: 'disc', name: 'Skipjack', code: 'DLRDU', cd: 120, delay: 1.5, kind: 'pod', pod: 'disc', icon: 'disc', cat: 'weapon', tint: '#4fc3ff', desc: 'Throws saw discs that bounce off rocks and heavies, harder each time. Face a returning disc to catch it, or it cuts you.' },
  { id: 'cryo', name: 'Hoarfrost', code: 'DRURD', cd: 120, delay: 1.5, kind: 'pod', pod: 'cryo', icon: 'cryo', cat: 'weapon', tint: '#4fc3ff', desc: 'Sprays cold. Small enemies freeze solid and shatter under a heavy blow, heavies slow down and their armour turns brittle.' },
], { harpoon: { c: 6, r: 0 }, disc: { c: 7, r: 1 }, cryo: { c: 7, r: 1 } });
GEAR.sets.push('g-support');
GEAR.sheets.push((w, wt, guns) => { const L = [], has = id => SAVE.loadout.includes(id); if (has('harpoon')) L.push('sup-dart'); if (has('disc')) L.push('sup-disc'); if (has('cryo')) L.push('sup-ice'); return L; });

/* ---------- shared bits ---------- */
function supBoss(a) { return !!(a.colo || a.alpha); }
function supBig(a) { return !!(a.big || a.type === 'titan'); }
function supHeavy(a) { return arsBig(a); } // brute, charger, spewer, titan, machines and Coda heavies, primes
function supLive(a) { return a.hp > 0 && !(a.emerge > 0) && !a.under && !(a.dropIn > 0) && !(a.warp > 0); }
function supMid(a) { return groundZ(a.x, a.y) + (a.z || 0) + (a.d.fly ? a.h || 0 : clamp(a.r * 0.9, 8, 26)); }
/* is the straight line free of rocks, gates and cliffs? z = absolute heights (only used on maps that have them) */
function supClear(x0, y0, z0, x1, y1, z1) {
  const w = G.world, d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 12);
  if (w.gates && fenceOccludes(x0, y0, x1, y1)) return false;
  for (let i = 1; i < n; i++) { const f = i / n; if (f * d < 14 || (1 - f) * d < 14) continue; if (rockHit(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, -3)) return false; }
  return !w.h25 || h25Los(x0, y0, z0, x1, y1, z1);
}
function supSee(a) { const p = G.player; return supClear(p.x, p.y, groundZ(p.x, p.y) + (p.z || 0) + 26, a.x, a.y, supMid(a) + 6); }
/* stop whatever it was doing (a leap, a dive, a charge, an aimed shot) so it wakes up walking, as stunArea does */
function supCalm(a) {
  a.bite = a.lunge = 0;
  if (supBoss(a) || supBig(a)) return;
  if (a.type === 'brute' || a.type === 'charger' || a.type === 'hunter') { a.state = 0; a.stT = Math.max(a.stT || 0, 1); }
  else if (a.type === 'flyer') { a.state = 3; a.stT = 0.7; a.chx = a.chx || Math.cos(a.ang); a.chy = a.chy || Math.sin(a.ang); }
  else if (a.d.under) { if (a.state === 3) { a.state = 2; a.stT = 1; } }
  else if (a.d.mach || a.d.coda) { a.state = 0; a.open = false; a.chg = 0; a.burstN = 0; a.atkT = Math.max(a.atkT || 0, 0.8); }
}
function supTrigger(p, held) { return mouse.down && !mouse.consumed && !held && !G.menu.ready && !G.menu.open && !p.sprint; }
/* the parts of the usual trigger that a weapon with its own gear() still needs: reload countdown, and what to do when it is empty */
function supReloading(p, w, d, dt) {
  if (p.reloadT <= 0) return false;
  p.reloadT -= dt; if (p.reloadT <= 0) { w.ammo = d.mag; w.mags--; p.reloadT = 0; }
  return true;
}
function supEmpty(p, w) { if (w.mags > 0) { startReload(); return; } AU.play('empty'); p.fireT = 0.3; const pw = p.weapons[0]; msg('Out of ammo'); swapWeapon(pw.ammo + pw.mags > 0 ? 0 : 2); }
function supMark(a, k) { G.hits++; aimHit(a, k); }
function supPuff(x, y, h, vx, vy, vh, life, s0, s1, r, g, b, a) { // smoke that works in every view
  if (air25On()) { const q = fx25Puff(x, y, h, vx, vy, vh, life, s0, s1, r, g, b, a); q.drag = 2.4; q.wind = 0.5; q.fout = 0.15; return q; }
  const q = part(x, y + v25Lift(h) * 0.9, vx, vy, life, s0 * 1.2, 'rgba(' + r + ',' + g + ',' + b + ',' + (a * 0.8).toFixed(2) + ')', 0.92, (s1 - s0) / life); q.kind = 3; return q;
}

/* ================= TL-3 Tether ================= */
function supHarpoon(p, w, d, dt, held) {
  p.fireT -= dt;
  const R = SPK.rope, trig = supTrigger(p, held);
  if (R) { if (trig) R.held += dt; else R.held = 0; return; } // the winch runs in supRopeTick
  if (supReloading(p, w, d, dt) || !trig || p.fireT > 0) return;
  if (w.ammo <= 0) { supEmpty(p, w); return; }
  const a = p.ang + aimOff(d) + (Math.random() - 0.5) * (injured('arm') ? INJ.armSpread * 0.02 : 0), mx = p.x + Math.cos(a) * 20, my = p.y + Math.sin(a) * 20;
  const b = fireBullet(mx, my, a, d.speed, d.dmg, 0, d.range / d.speed, null, d.color); if (!b) return;
  w.ammo--; p.fireT = d.rate; G.shots++;
  b.pen = d.pen; b.pb = 16; b.g = SUP_DART;
  SPK.rope = { st: 'fly', b, w, a: null, x: mx, y: my, z: groundZ(mx, my) + 30, ang: a, t: 0, held: 0, block: 0, stuck: 0, reel: false, ref: true, snd: 0, tug: 0 };
  gunKick(p, w); // 04n-gun
  recordShot(260, p, d); muzzleFx(mx, my, p.ang, false, null, 'c'); AU.play('tube');
  for (let i = 0; i < 4; i++) supPuff(mx, my, 32, Math.cos(a + rand(-0.4, 0.4)) * 90, Math.sin(a + rand(-0.4, 0.4)) * 90, 8, 0.5, 4, 13, 205, 208, 210, 0.4);
}
const SUP_DART = { // the harpoon in flight
  step(b) { const R = SPK.rope; if (R && R.b === b) { R.x = b.x; R.y = b.y; R.z = V25.on ? pl25ShotAbs(b) : 0; } },
  end(b, a) {
    const R = SPK.rope; if (!R || R.b !== b) return true;
    recordSnap(b); R.b = null; R.x = b.x; R.y = b.y; R.z = V25.on ? pl25ShotAbs(b) : 0; R.t = 0;
    if (a) {
      const small = !supHeavy(a) && !a.colo && a.hp > SUP_ROPE.small, k = damageAlien(a, small ? SUP_ROPE.small : b.dmg * s25Dmg(b, a), small ? 0 : b.vx, small ? 0 : b.vy, false, b.pen); // a small one is hooked, not killed
      supMark(a, k); addLight(b.x, b.y, 90, '255,210,150', 0.08, 0.8);
      if (k === 'bounce') { supRopeBack(true); G.player.fireT = 0.3; return true; }
      if (a.hp <= 0 || a.colo) { supRopeBack(false); return true; }
      R.a = a; R.ref = false; R.st = supHeavy(a) ? 'heavy' : 'small'; R.hold = supBoss(a) || supBig(a) ? SUP_ROPE.bossHold : SUP_ROPE.hold;
      if (R.st === 'small') supCalm(a); AU.play('acclip', 0, b.x, b.y);
      return true;
    }
    const w = G.world, inside = b.x > 4 && b.y > 4 && b.x < w.W - 4 && b.y < w.H - 4;
    let rock = b.wall && inside && !(w.gates && rocksAt(b.x, b.y).some(q => q.gate && d2(q.x, q.y, b.x, b.y) < q.r * q.r));
    if (rock) { R.st = 'rock'; R.ref = true; AU.play('stonehit', 0, b.x, b.y); } else supRopeBack(true);
    return true;
  },
  draw() {}, // the cable draws its own harpoon
};
function supRopeBack(ref) { // the harpoon lets go and is wound in; ref = it can be fired again
  const R = SPK.rope; if (!R || R.st === 'back') return;
  if (R.b) { R.b.on = false; R.b = null; }
  R.st = 'back'; R.ref = ref; R.a = null; R.reel = false; R.t = 0;
}
function supRopeR(p, w) { // R lets go of whatever is on the cable
  if (!SPK.rope) return false;
  if (SPK.rope.st !== 'fly') supRopeBack(SPK.rope.st === 'rock'); return true;
}
function supRopeTick(dt) {
  const R = SPK.rope; if (!R) return;
  const p = G.player, a = R.a; R.t += dt; R.snd -= dt; R.tug = Math.max(0, R.tug - dt);
  if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp || p.weapons[1] !== R.w && p.weapons[0] !== R.w) { if (R.b) R.b.on = false; SPK.rope = null; return; }
  if (R.st === 'fly') { if (!R.b.on || R.b.g !== SUP_DART) supRopeBack(true); return; }
  if (R.st === 'back') { // winding in
    const dx = p.x - R.x, dy = p.y - R.y, D = Math.hypot(dx, dy), s = 1000 * dt; R.ang = Math.atan2(-dy, -dx);
    if (D <= s + 24 || R.t > 1.2) { if (R.ref) R.w.mags = Math.min(R.w.def.maxMags, R.w.mags + 1); SPK.rope = null; AU.play('acbolt'); if (curWeapon() === R.w && R.w.ammo <= 0 && R.w.mags > 0) startReload(); return; }
    R.x += dx / D * s; R.y += dy / D * s; R.z = lerp(R.z, groundZ(p.x, p.y) + 26, Math.min(1, dt * 5)); return;
  }
  if (a) { if (a.hp <= 0 || a.under) { supRopeBack(false); return; } R.x = a.x; R.y = a.y; R.z = supMid(a); }
  const dx = R.x - p.x, dy = R.y - p.y, D = Math.hypot(dx, dy) || 1, ux = dx / D, uy = dy / D; R.ang = Math.atan2(dy, dx);
  const free = supClear(p.x, p.y, groundZ(p.x, p.y) + (p.z || 0) + 28, R.x - ux * 6, R.y - uy * 6, R.z + 8);
  R.block = free ? 0 : R.block + dt;
  if (R.block > 0.3 || D > SUP_ROPE.max || curWeapon() !== R.w || p.ragT > 0) { // something in the way, too far, gun put away
    if (R.block > 0.3 || D > SUP_ROPE.max) { AU.play('acbolt'); msg('Cable let go'); } if (R.st === 'small') a.stun = Math.max(a.stun || 0, 0.4); supRopeBack(R.st === 'rock'); return;
  }
  if (R.st === 'small') { supRopePull(R, a, p, ux, uy, D, dt); return; }
  if (R.st === 'heavy') {
    a.aggro = true;
    if ((a.type === 'brute' || a.type === 'charger') && !a.alpha) { if (a.state) { a.state = 0; R.tug = 0.35; AU.play('heavyservo', 0, a.x, a.y); } a.stT = Math.max(a.stT || 0, 0.6); } // it can't get up speed on the cable
    if (R.t > R.hold) { burst(a.x, a.y, 8, a.d.color, 140, 0.5, 3); AU.play('acbolt'); supRopeBack(false); return; }
  } else if (R.t > 12) { supRopeBack(true); return; }
  // the winch: you go to it
  const stop = p.r + 14 + (a ? a.r : 8);
  R.reel = R.held > 0.16 && D > stop && !(p.jumpT > 0) && !(p.diveT > 0) && !(p.proneT > 0);
  if (R.reel) {
    const x = p.x, y = p.y, s = Math.min(SUP_ROPE.reel * dt, D - stop); moveOnFoot(p, ux * s, uy * s, false);
    const got = (p.x - x) * ux + (p.y - y) * uy; R.stuck = got < s * 0.35 ? R.stuck + dt : 0; p.vx = ux * 190; p.vy = uy * 190;
    if (R.snd <= 0) { R.snd = 0.13; AU.play('servo'); }
    if (Math.random() < dt * 30) supPuff(p.x, p.y, 3, -ux * 40 + rand(-20, 20), -uy * 40 + rand(-20, 20), 10, 0.6, 5, 13, 150, 138, 122, 0.35);
    if (R.stuck > 0.3) { supRopeBack(R.st === 'rock'); return; }
  }
  if (R.st === 'rock' && D <= stop + 2 && R.held > 0.16) supRopeBack(true); // arrived: pull it out
}
function supRopePull(R, a, p, ux, uy, D, dt) { // a small enemy comes along on its back
  const near = p.r + a.r + 14; a.aggro = true;
  if (D <= near + 0.5) { a.stun = Math.max(a.stun || 0, SUP_ROPE.lay); a.vx = a.vy = 0; AU.play('punch', 0, a.x, a.y); feelShake(2); supRopeBack(false); return; }
  const v = Math.min(SUP_ROPE.pull, (D - near) / dt); a.stun = Math.max(a.stun || 0, 0.14); a.vx = -ux * v / 0.85; a.vy = -uy * v / 0.85; a.ang += angDiff(a.ang, Math.atan2(-uy, -ux)) * Math.min(1, dt * 12);
  if (R.last != null) R.stuck = R.last - D < v * dt * 0.25 ? R.stuck + dt : 0; R.last = D;
  if (R.stuck > 0.4) { a.stun = 0.5; a.vx = a.vy = 0; supRopeBack(false); return; }
  if (R.snd <= 0) { R.snd = 0.13; AU.play('servo'); }
  queryAliens(a.x, a.y, a.r + 24); // it bowls over whoever stands in the way
  for (let n = 0; n < nearN; n++) { const o = G.aliens[NEAR[n]]; if (o === a || !supLive(o) || o.colo || supHeavy(o) || o.d.fly || o.stun > 0.2 || o.tut || d2(o.x, o.y, a.x, a.y) > (o.r + a.r + 5) ** 2) continue; o.stun = 0.6; o.aggro = true; supCalm(o); o.vx = -ux * 160 + uy * 120; o.vy = -uy * 160 - ux * 120; }
  if (Math.random() < dt * 40) supPuff(a.x, a.y, 3, rand(-25, 25), rand(-25, 25), 8, 0.7, 5, 14, 150, 138, 122, 0.35);
}
function supRopeHud(p, w, d) {
  const R = SPK.rope, rel = p.reloadT > 0; let big, f = 1, cls = 'w-bar', pips = '<em>' + SMALL.mag + '×' + w.mags + '</em>';
  if (R && R.st === 'heavy') { const l = Math.max(0, R.hold - R.t); big = '<span class="w2s' + (l < 1.5 ? ' ov' : '') + '">HOLDING ' + l.toFixed(1) + 's</span>'; f = l / R.hold; cls += l < 1.5 ? ' low' : ''; }
  else if (R && R.st === 'rock') big = '<span class="w2s">ANCHORED</span>';
  else if (R) big = '<span class="w2s">' + (R.st === 'fly' ? 'CABLE OUT' : 'WINCH') + '</span>';
  else if (rel) { big = '<span class="rl">LOADING</span>'; f = 1 - p.reloadT / (p.reloadMax || d.reload); cls += ' rel'; }
  else { big = '<b class="' + (w.ammo ? '' : 'empty') + '">' + w.ammo + '</b><small>/1</small>'; f = w.ammo; }
  if (R && (R.st === 'heavy' || R.st === 'rock')) pips += '<span class="rkl">R LETS GO</span>'; else if (!w.mags && !w.ammo) pips += '<span class="noammo">NO HARPOONS</span>';
  HUD.set('roundTxt', 'html', big); HUD.set('magPips', 'html', pips); HUD.set('ammoFill', 'width', (clamp(f, 0, 1) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', cls);
}

/* ================= RD-7 Skipjack ================= */
function supDiscShot(b, p, w) {
  b.pierce = true; b.hits = []; b.life = b.max = 30; b.loud = true;
  b.g = { n: 0, hn: 0, t: 0, back: 0, base: b.dmg, sp: 0, w, tr: [], tt: 0, spin: Math.random() * 9, step: supDiscStep, end: supDiscEnd, draw: supDiscDraw };
  SPK.out.push(b);
}
function supDiscFlat(b) { if (G.world.h25) { b.g0 = h25At(b.x, b.y); b.az = Math.max(b.az, b.g0 + 14); b.vz = 0; b.zd = 0; } } // after a bounce it skims the ground it is over
function supDiscTurn(b, nx, ny, x, y) { // off a surface with normal nx, ny at x, y
  const g = b.g, dot = b.vx * nx + b.vy * ny; b.x = x; b.y = y;
  if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; } else if (dot < 1) { b.vx = nx * 600; b.vy = ny * 600; }
  g.n++; g.hn = 0; b.hits.length = 0; b.dmg = g.base * Math.pow(SUP_DISC.grow, g.n); supDiscFlat(b);
  if (g.n >= SUP_DISC.bounces && !g.back) g.back = 0.001;
  if (!g.back) { // it leans toward an enemy that is nearly in its way
    const sp = Math.hypot(b.vx, b.vy), va = Math.atan2(b.vy, b.vx); let best = 0, bd = 1e9;
    queryAliens(b.x, b.y, 380);
    for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (!supLive(a) || a.d.fly) continue; const D = Math.hypot(a.x - b.x, a.y - b.y); if (D < a.r + 12 || D > 380) continue; const o = angDiff(va, Math.atan2(a.y - b.y, a.x - b.x)); if (Math.abs(o) < SUP_DISC.nudge && D < bd && supClear(b.x, b.y, groundZ(b.x, b.y) + 16, a.x, a.y, supMid(a) + 6)) { bd = D; best = o; } }
    if (!best) { const p = G.player, o = angDiff(va, Math.atan2(p.y - b.y, p.x - b.x)); if (Math.abs(o) < 0.4) best = o; } // nobody there: toward him, so a straight throw at a rock comes straight back
    if (best) { b.vx = Math.cos(va + best) * sp; b.vy = Math.sin(va + best) * sp; }
  }
  sparkHit(b.x, b.y, -b.vx, -b.vy, 6, 'a'); addLight(b.x, b.y, 110, '255,200,120', 0.08, 0.9); AU.play('shieldhit', 0, b.x, b.y);
}
function supDiscWall(b) { // which way does the thing it ran into face?
  const w = G.world, p0x = b.x - b.vx / 60, p0y = b.y - b.vy / 60;
  if (b.x < 0 || b.y < 0 || b.x > w.W || b.y > w.H) { const x = clamp(b.x, 4, w.W - 4), y = clamp(b.y, 4, w.H - 4), nx = Math.sign(x - b.x), ny = Math.sign(y - b.y), l = Math.hypot(nx, ny) || 1; supDiscTurn(b, nx / l, ny / l, x, y); return; }
  let best = null, bd = 1e9; for (const q of rocksAt(b.x, b.y)) { const D = Math.hypot(b.x - q.x, b.y - q.y) - q.r * 0.9; if (D < 6 && D < bd) { bd = D; best = q; } }
  if (best && !best.gate) { const D = Math.hypot(b.x - best.x, b.y - best.y) || 1, nx = (b.x - best.x) / D, ny = (b.y - best.y) / D, R = best.r * 0.9 + 4; supDiscTurn(b, nx, ny, best.x + nx * R, best.y + ny * R); return; }
  if (w.h25 && !best) { const e = 10, gx = h25At(b.x - e, b.y) - h25At(b.x + e, b.y), gy = h25At(b.x, b.y - e) - h25At(b.x, b.y + e), l = Math.hypot(gx, gy); if (l > 2) { supDiscTurn(b, gx / l, gy / l, p0x + gx / l * 4, p0y + gy / l * 4); return; } } // a cliff: away from the slope
  const l = Math.hypot(b.vx, b.vy) || 1; supDiscTurn(b, -b.vx / l, -b.vy / l, p0x, p0y);
}
function supDiscEnd(b) {
  const g = b.g;
  if (b.life <= 0 || (g.back && b.wall) || g.n > SUP_DISC.bounces + 3) { b.x -= b.vx / 60; b.y -= b.vy / 60; supDiscLie(b.x, b.y, g.w); AU.play('stonehit', 0, b.x, b.y); recordSnap(b); return true; }
  if (b.wall) { b.wall = false; supDiscWall(b); } else { const l = Math.hypot(b.vx, b.vy) || 1; supDiscTurn(b, -b.vx / l, -b.vy / l, b.x - b.vx / 45, b.y - b.vy / 45); }
  b.on = true; return true;
}
function supDiscLie(x, y, w) { if (SPK.lost.length > 11) SPK.lost.shift(); SPK.lost.push({ x: clamp(x, 14, G.world.W - 14), y: clamp(y, 14, G.world.H - 14), w, t: 0, a: Math.random() * TAU }); }
function supDiscGain(w) { // a caught or picked up disc: into the stack, else into the spares (6 make a stack)
  if (w.ammo < w.def.mag) w.ammo++; else if ((w.supN = (w.supN || 0) + 1) >= w.def.mag && w.mags < w.def.maxMags) { w.mags++; w.supN = 0; }
  else w.supN = Math.min(w.supN, w.def.mag);
}
function supDiscStep(b, dt) {
  const g = b.g, p = G.player; g.t += dt; g.spin += dt * 26; g.tt -= dt;
  if (g.tt <= 0) { g.tt = 0.016; g.tr.push(b.x, b.y, V25.on ? pl25ShotAbs(b) : 0); if (g.tr.length > 27) g.tr.splice(0, 3); }
  if (g.hn < b.hits.length) { // it met someone since the last frame: heavies turn it round
    for (; g.hn < b.hits.length; g.hn++) { const a = b.hits[g.hn]; if (!a.colo && !supHeavy(a)) continue;
      const D = Math.hypot(b.x - a.x, b.y - a.y) || 1, R = a.r + 5, nx = (b.x - a.x) / D, ny = (b.y - a.y) / D; if (g.back) { g.hn++; break; } supDiscTurn(b, nx, ny, a.x + nx * R, a.y + ny * R); b.hits.push(a); g.hn = 1; break; }
  }
  if (!g.back && g.t > SUP_DISC.back) { g.back = 0.001; b.hits.length = 0; g.hn = 0; }
  const dx = p.x - b.x, dy = p.y - b.y, D = Math.hypot(dx, dy) || 1;
  if (g.back) { // home, turning harder the longer it takes
    g.back += dt; const sp = 560, a = Math.atan2(b.vy, b.vx), t = (5 + 7 * g.back) * dt, na = p.dead ? a : a + clamp(angDiff(a, Math.atan2(dy, dx)), -t, t); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; supDiscFlat(b);
    if (g.back > 3) b.life = 0;
  }
  else if (g.n && D < 360 && !p.dead) { // a bounced disc that is nearly on its way to him bends the rest of the way, so it can be caught instead of circling round behind him
    const va = Math.atan2(b.vy, b.vx), o = angDiff(va, Math.atan2(dy, dx)), sp = Math.hypot(b.vx, b.vy); if (Math.abs(o) < 0.22) { const na = va + clamp(o, -2 * dt, 2 * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
  }
  if ((g.back || g.n) && g.t > 0.2 && D < p.r + 13 && !p.dead && !(p.dropT > 0) && b.vx * dx + b.vy * dy > -1) {
    if (p.diveT > 0 || p.proneT > 0 || p.jumpT > 0 || p.ragT > 0 || p.mech || p.car || p.emp) return; // over his head, or off the hull
    b.on = false; b.life = -1;
    const own = p.weapons.includes(g.w);
    if (own && Math.abs(angDiff(p.ang, Math.atan2(-dy, -dx))) < SUP_DISC.arc) { supDiscGain(g.w); feelKick(b.vx / 1000, b.vy / 1000, 6); SPK.caught = G.t; AU.play('pickup'); AU.play('equip'); return; }
    hurtPlayer(SUP_DISC.self, false, b.x, b.y, 'your own disc'); AU.play('slash'); supDiscLie(p.x + dx * 0.5, p.y + dy * 0.5, g.w);
  }
}
function supDiscTick(dt) {
  const p = G.player;
  for (let i = SPK.out.length; i-- > 0;) { const b = SPK.out[i]; if (!b.on || !b.g || b.g.step !== supDiscStep) SPK.out.splice(i, 1); }
  for (let i = SPK.lost.length; i-- > 0;) { const q = SPK.lost[i]; q.t += dt;
    if (q.t > SUP_DISC.lie) SPK.lost.splice(i, 1);
    else if (q.t > 0.5 && !p.dead && !(p.dropT > 0) && !p.mech && !p.car && p.weapons.includes(q.w) && d2(q.x, q.y, p.x, p.y) < 30 * 30) { SPK.lost.splice(i, 1); supDiscGain(q.w); AU.play('pickup'); } }
}

/* ================= CS-2 Hoarfrost ================= */
function supCryo(p, w, d, dt, held) {
  p.fireT -= dt;
  if (supReloading(p, w, d, dt) || !supTrigger(p, held)) return;
  if (w.ammo <= 0) { if (p.fireT <= 0) supEmpty(p, w); return; }
  SPK.spray = 0.12; AU.loop('gas', 0.6, p.x, p.y); supSprayFx(p, d, dt);
  if (p.fireT > 0) return;
  p.fireT += d.rate; if (p.fireT < 0) p.fireT = d.rate; w.ammo--; COMBAT.lowMag(w); gunKick(p, w); w.hot = 0; recordNoise(150, p);
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), R = d.range, z0 = groundZ(p.x, p.y) + (p.z || 0) + 26, hit = [];
  queryAliens(p.x + ca * R * 0.5, p.y + sa * R * 0.5, R * 0.5 + 40 + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (!supLive(a)) continue; const dx = a.x - p.x, dy = a.y - p.y, D = Math.hypot(dx, dy);
    if (D > R + a.r || (D > a.r + 16 && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > SUP_COLD.half + Math.atan2(a.r * 0.8, D))) continue;
    hit.push(a);
  }
  for (const a of hit) if (supSee(a)) { damageAlien(a, d.dmg, ca * 8, sa * 8, true); if (a.hp > 0) supChill(a, 1); }
  for (const f of G.fires) { const dx = f.x - p.x, dy = f.y - p.y, D = Math.hypot(dx, dy); if (D > R + f.r * 0.6 || (D > f.r * 0.7 && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > SUP_COLD.half + Math.atan2(f.r * 0.6, D))) continue;
    f.life -= 1.1; f.r = Math.max(16, f.r * 0.94); if (G.t > SPK.stm) { SPK.stm = G.t + 0.3; AU.play('vent', 0, f.x, f.y); } for (let i = 0; i < 2; i++) supPuff(f.x + rand(-f.r, f.r) * 0.6, f.y + rand(-f.r, f.r) * 0.6, 8, rand(-10, 10), rand(-10, 10), 50, 1.1, 8, 26, 205, 212, 216, 0.4); }
  SPK.patchT -= d.rate;
  if (SPK.patchT <= 0) { SPK.patchT = 0.3; supIceAt(p, ca, sa, z0); }
}
function supSprayFx(p, d, dt) {
  const v3 = V25.on && air25On(), ca = Math.cos(p.ang), sa = Math.sin(p.ang); let mx = p.x + ca * 27, my = p.y + sa * 27, h = 0;
  if (V25.on) { const m = pl25Muzzle(p); mx = m.x + ca * 3; my = m.y + sa * 3; h = m.z; }
  let n = (SPK.sn += dt * (fxOn() ? 95 : 45)); SPK.sn %= 1;
  while (n-- >= 1) { const a = p.ang + rand(-1, 1) * SUP_COLD.half * 0.8, v = d.speed * rand(0.75, 1.25), L = rand(0.42, 0.62), s = rand(-0.02, 0), x = mx + Math.cos(a) * v * s, y = my + Math.sin(a) * v * s;
    if (v3) { const q = fx25Puff(x, y, h, Math.cos(a) * v * 1.35, Math.sin(a) * v * 1.35, rand(-46, -14), L * 1.35, 2.2, rand(20, 32), 196, 226, 244, 0.42); q.drag = 1.6; q.fout = 0.05; }
    else { const q = part(x, y + v25Lift(h), Math.cos(a) * v * 1.25, Math.sin(a) * v * 1.25 - v25Lift(h) * 1.4, L, 3.5, 'rgba(198,230,248,.36)', 0.965, 46); q.kind = 3; }
    if (Math.random() < 0.4) { const q = part(x, y + v25Lift(h), Math.cos(a) * v * 1.5, Math.sin(a) * v * 1.5 - v25Lift(h) * 1.6, L * 0.8, rand(1, 2), '#f2fbff', 0.97); } }
  addLight(mx + ca * 60, my + sa * 60, 130, '150,215,255', 0.05, 0.5);
}
/* cold reaches an enemy: k = 1 for one tick of the sprayer */
function supChill(a, k) {
  if (supBoss(a) || a.rangeDummy && a.colo) return;
  if (a.burn > 0) { a.burn = 0; supPuff(a.x, a.y, a.r, 0, 0, 40, 0.8, 8, 20, 215, 220, 224, 0.5); return; }
  if (a.supF == null) a.supF = 0;
  if (!SPK.cold.includes(a)) SPK.cold.push(a);
  a.supHit = 0.5; a.supF = Math.min(1, a.supF + (supHeavy(a) ? SUP_COLD.big : SUP_COLD.build) * k);
  if (supHeavy(a)) { if (a.supF >= 0.5) { if (!(a.supBrit > 0)) AU.play('cshield', 0, a.x, a.y); a.supBrit = SUP_COLD.brit; } return; }
  if (a.supF >= 1 && !(a.supIce > 0)) { supCalm(a); a.vx = a.vy = 0; AU.play('cshield', 0, a.x, a.y); addLight(a.x, a.y, 90, '170,225,255', 0.2, 0.9); a.supSd = (Math.random() * 3) | 0; }
  if (a.supF >= 1) { a.supIce = SUP_COLD.ice; a.stun = Math.max(a.stun || 0, SUP_COLD.ice); }
}
function supIceAt(p, ca, sa, z0) { // a patch of ice where the spray meets the ground
  const w = G.world, m = screenToWorld(mouse.sx, mouse.sy), D = clamp(Math.hypot(m.x - p.x, m.y - p.y), 115, 225), j = rand(-22, 22);
  let L = 0; for (let s = 24; s <= D; s += 12) { const x = p.x + ca * s, y = p.y + sa * s; if (x < 20 || y < 20 || x > w.W - 20 || y > w.H - 20 || rockHit(x, y, 6) || (w.h25 && h25At(x, y) > z0)) break; L = s; }
  if (L < 80) return;
  const x = p.x + ca * L - sa * j, y = p.y + sa * L + ca * j;
  for (const q of SPK.ice) if (d2(q.x, q.y, x, y) < 34 * 34) { q.t = Math.max(q.t, SUP_COLD.patchT); q.r = Math.min(SUP_COLD.patchR, q.r + 5); return; }
  if (SPK.ice.length >= SUP_COLD.patches) SPK.ice.shift();
  SPK.ice.push({ x, y, r: SUP_COLD.patchR * 0.6, t: SUP_COLD.patchT, a: Math.random() * TAU });
}
function supOnIce(x, y) { for (const q of SPK.ice) if (d2(x, y, q.x, q.y) < q.r * q.r) return q; return null; }
function supColdTick(dt) {
  const p = G.player; SPK.spray = Math.max(0, SPK.spray - dt);
  for (let i = SPK.cold.length; i-- > 0;) {
    const a = SPK.cold[i]; a.supHit = Math.max(0, (a.supHit || 0) - dt); if (a.supBrit > 0) a.supBrit -= dt;
    if (a.supIce > 0) { a.supIce -= dt; if (a.burn > 0) a.supIce = 0; if (a.supIce > 0) { a.stun = Math.max(a.stun || 0, 0.1); a.supF = 1; } else { a.supF = 0.35; a.stun = 0; if (a.hp > 0) supShards(a.x, a.y, supLiftOf(a), 4, 60, 0.5); } }
    else if (!a.supHit) a.supF = Math.max(0, a.supF - SUP_COLD.fade * dt);
    if (a.hp <= 0 || (a.supF <= 0 && !(a.supBrit > 0))) { SPK.cold.splice(i, 1); if (a.hp <= 0 && a.supIce > 0) supBreak(a); a.supF = 0; a.supIce = 0; }
  }
  while (SPK.pops.length) { // someone was shattered: the pieces cut whoever stands next to him
    const q = SPK.pops.pop(), hit = []; queryAliens(q.x, q.y, SUP_COLD.shR + ALIEN_REACH);
    for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a === q.a || !supLive(a) || d2(a.x, a.y, q.x, q.y) > (SUP_COLD.shR + a.r) ** 2) continue; hit.push(a); }
    for (const a of hit) { const D = Math.hypot(a.x - q.x, a.y - q.y) || 1; damageAlien(a, SUP_COLD.shDmg, (a.x - q.x) / D * 260, (a.y - q.y) / D * 260, false, 2); if (a.hp > 0 && !(a.supIce > 0)) supChill(a, 2.5); }
  }
  for (let i = SPK.ice.length; i-- > 0;) {
    const q = SPK.ice[i]; q.t -= dt; if (q.t <= 0) { SPK.ice.splice(i, 1); continue; } if (q.t < 1.2) continue;
    queryAliens(q.x, q.y, q.r + 20);
    for (let n = 0; n < nearN; n++) {
      const a = G.aliens[NEAR[n]]; if (!supLive(a) || a.colo || a.d.fly || a.air || a.stun > 0 || d2(a.x, a.y, q.x, q.y) > q.r * q.r) continue;
      if ((a.type === 'brute' || a.type === 'charger') && !a.alpha) { if (a.state === 2) { a.state = 0; a.stT = 2.5; a.stun = 1.3; q.t = 1; AU.play('skid', 0, a.x, a.y); supShards(a.x, a.y, 6, 8, 120, 0.6); COMBAT.event(a, 'stagger'); break; } continue; } // a charge ends on its back, and the ice is gone
      if (a.d.hvy || supBoss(a) || supBig(a) || a.state === 2) continue;
      if (a.supT === G.t) continue; const k = Math.exp(-dt * 7); if (a.supT > G.t - 0.1) { a.vx = lerp(a.vx, a.supVx, k); a.vy = lerp(a.vy, a.supVy, k); } a.supT = G.t; a.supVx = a.vx; a.supVy = a.vy; // no grip: it keeps sliding the way it was going
    }
  }
  if (SPK.ice.length && !p.dead && !(p.dropT > 0) && !p.mech && !p.car && !p.emp && !(p.jumpT > 0) && !(SPK.rope && SPK.rope.reel) && supOnIce(p.x, p.y) && !hasBooster('surefoot')) { const k = Math.exp(-dt * 6); p.vx = lerp(p.vx, SPK.pvx, k); p.vy = lerp(p.vy, SPK.pvy, k); }
  SPK.pvx = p.vx; SPK.pvy = p.vy;
  for (let i = SPK.shards.length; i-- > 0;) { const s = SPK.shards[i]; s.t -= dt; if (s.t <= 0) { SPK.shards.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.h += s.vh * dt; s.vh -= 620 * dt; s.a += s.w * dt; if (s.h < 1) { s.h = 1; s.vh *= -0.3; s.vx *= 0.5; s.vy *= 0.5; s.w *= 0.4; } }
}
function supLiftOf(a) { return (a.z || 0) + (a.d.fly ? a.h || 0 : 0) + a.r * 0.8; }
function supShards(x, y, h, n, v, k) { // bits of ice
  if (!fxOn()) n = Math.ceil(n / 2);
  while (n-- > 0 && SPK.shards.length < 90) { const a = Math.random() * TAU, s = v * rand(0.4, 1.2); SPK.shards.push({ x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, h: h * rand(0.3, 1.2), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vh: rand(60, 230), a, w: rand(-14, 14), r: rand(2.2, 5.5) * k, t: rand(0.6, 1.5), c: n % 3 }); }
}
function supBreak(a) { // looks and sound of a frozen body bursting
  const h = supLiftOf(a); supShards(a.x, a.y, h, 16, 230, clamp(a.r / 14, 0.8, 1.6)); AU.play('cpop', a.r > 14 ? 1 : 0, a.x, a.y); addLight(a.x, a.y, 170, '190,232,255', 0.16, 1.4);
  for (let i = 0; i < 6; i++) { const t = Math.random() * TAU; supPuff(a.x, a.y, h * 0.6, Math.cos(t) * 90, Math.sin(t) * 90, 20, 0.7, 8, 26, 214, 236, 248, 0.5); }
}

/* ---------- hooks ---------- */
gearOn('reset', () => {
  if (!SPK.reg) { SPK.reg = true; pl25Shadows('supDart', 'supDiscOne', 'supLostOne', 'supIced'); } // 07p loads after this file
  SPK.rope = null; for (const k of ['out', 'lost', 'cold', 'ice', 'pops', 'shards']) SPK[k].length = 0; SPK.spray = SPK.patchT = SPK.pvx = SPK.pvy = SPK.stm = 0; });
gearOn('tick', dt => { supRopeTick(dt); if (SPK.out.length || SPK.lost.length) supDiscTick(dt); supColdTick(dt); });
gearOn('foeSpeed', a => { let m = 1; const R = SPK.rope; if (R && R.a === a && R.st === 'heavy') m = supBoss(a) || supBig(a) ? SUP_ROPE.bossSlow : SUP_ROPE.slow; if (a.supF > 0) m *= 1 - (supBig(a) ? 0.25 : supHeavy(a) ? 0.5 : 0.65) * a.supF; return m; });
gearOn('foeArmour', (arm, a) => a.supBrit > 0 ? Math.max(0, arm - 1) : arm);
gearOn('dealt', (a, pen, quiet, dmg) => { // a frozen body under a heavy blow
  if (!(a.supIce > 0) || quiet || !(dmg > 0)) return 1;
  const p = G.player, melee = MEL.now && !G.ally;
  if (!melee && dmg < 60 && !(pen >= 3)) return 1;
  a.supIce = 0; a.supF = 0; a.stun = Math.min(a.stun || 0, 0.4); supBreak(a); SPK.pops.push({ a, x: a.x, y: a.y });
  return Math.max(2.5, 1 + SUP_COLD.shatter / dmg);
});

/* ================= drawing ================= */
/* top-down pictures (and the stand-ins while the 2.5D sheets load), painted once */
function supArt() {
  if (SPK.art) return SPK.art;
  const A = SPK.art = {}, mk = (w, h, f) => { const c = fxCanvas(w, h), g = c.getContext('2d'); f(g); return c; };
  A.dart = mk(104, 40, g => { g.translate(52, 20); g.scale(4, 4); const s = g.createLinearGradient(0, -1, 0, 1.2); s.addColorStop(0, '#eef3f6'); s.addColorStop(0.5, '#9aa3aa'); s.addColorStop(1, '#40464c'); // 4 px per unit, tip to the right
    g.fillStyle = '#5b6268'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(-10, 0); g.lineTo(-12, 3.4 * k); g.lineTo(-9, 3.2 * k); g.lineTo(-6.5, 0); g.fill(); }
    g.fillStyle = s; g.fillRect(-11, -0.8, 18, 1.6); g.fillStyle = '#f2c230'; g.fillRect(-5, -1.2, 2.2, 2.4);
    g.fillStyle = s; g.beginPath(); g.moveTo(12.5, 0); g.lineTo(5.5, -1.9); g.lineTo(5.5, 1.9); g.fill(); for (const k of [-1, 1]) { g.beginPath(); g.moveTo(9, 0.8 * k); g.lineTo(3.4, 4.2 * k); g.lineTo(5.6, 1 * k); g.fill(); } });
  A.disc = mk(96, 96, g => { g.translate(48, 48); g.scale(5.6, 5.6); const s = g.createLinearGradient(-6, -6, 6, 6); s.addColorStop(0, '#f4f8fa'); s.addColorStop(0.5, '#a2abb2'); s.addColorStop(1, '#4c545b');
    g.fillStyle = s; g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineTo(Math.cos(a) * 6.2, Math.sin(a) * 6.2); g.lineTo(Math.cos(a + 0.1) * 7.8, Math.sin(a + 0.1) * 7.8); g.lineTo(Math.cos(a + 0.34) * 6.3, Math.sin(a + 0.34) * 6.3); } g.fill();
    g.fillStyle = '#23282d'; for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; g.beginPath(); g.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 1.1, 0, TAU); g.fill(); } g.beginPath(); g.arc(0, 0, 2.8, 0, TAU); g.fill(); g.fillStyle = '#ffa53a'; g.beginPath(); g.arc(0, 0, 1.5, 0, TAU); g.fill(); });
  let sd = 5; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const shard = (g, a, d, l, w, al) => { const c = Math.cos(a), s = Math.sin(a), x = c * d, y = s * d, tx = c * (d + l), ty = s * (d + l), q = g.createLinearGradient(x - s * w, y + c * w, x + s * w, y - c * w); q.addColorStop(0, 'rgba(120,180,214,' + al + ')'); q.addColorStop(0.48, 'rgba(176,222,244,' + al + ')'); q.addColorStop(0.52, 'rgba(240,251,255,' + al + ')'); q.addColorStop(1, 'rgba(190,228,246,' + al + ')');
    g.fillStyle = q; g.beginPath(); g.moveTo(x - s * w, y + c * w); g.lineTo(tx - s * w * 0.35, ty + c * w * 0.35); g.lineTo(tx + c * w * 0.5, ty + s * w * 0.5); g.lineTo(tx + s * w * 0.5, ty - c * w * 0.5); g.lineTo(x + s * w, y - c * w); g.fill(); g.strokeStyle = 'rgba(245,253,255,.5)'; g.lineWidth = 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(tx + c * w * 0.5, ty + s * w * 0.5); g.stroke(); };
  A.body = [0, 1, 2].map(() => mk(168, 168, g => { g.translate(84, 84); g.scale(4, 4); const q = g.createRadialGradient(-3, -4, 1, 0, 0, 17); q.addColorStop(0, 'rgba(232,248,255,.72)'); q.addColorStop(0.7, 'rgba(150,205,232,.6)'); q.addColorStop(1, 'rgba(120,185,218,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.fill(); for (let i = 0; i < 11; i++) shard(g, (i + rn() * 0.7) / 11 * TAU, 4 + rn() * 4, 7 + rn() * 5, 2 + rn() * 1.6, 0.7); for (let i = 0; i < 5; i++) shard(g, rn() * TAU, 0.5, 5 + rn() * 4, 2.4, 0.75); }));
  A.rime = mk(168, 168, g => { g.translate(84, 84); g.scale(4, 4); for (let i = 0; i < 18; i++) shard(g, (i + rn() * 0.8) / 18 * TAU, 11 + rn() * 2, 3 + rn() * 4, 1 + rn() * 1.1, 0.85); });
  A.ice = [0, 1].map(() => mk(256, 256, g => { // ground ice: a ragged pale sheet with cracks and a snowy rim
    g.translate(128, 128); const P = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = 98 + rn() * 26; P.push([Math.cos(a) * r, Math.sin(a) * r]); } const path = () => { g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
    const q = g.createRadialGradient(-26, -30, 6, 0, 0, 124); q.addColorStop(0, 'rgba(206,234,248,.62)'); q.addColorStop(0.55, 'rgba(120,176,206,.5)'); q.addColorStop(0.9, 'rgba(196,228,242,.6)'); q.addColorStop(1, 'rgba(226,244,252,.2)'); g.fillStyle = q; path(); g.fill();
    g.save(); path(); g.clip(); g.lineCap = 'round'; for (let i = 0; i < 9; i++) { let a = rn() * TAU, x = (rn() - 0.5) * 90, y = (rn() - 0.5) * 90; g.strokeStyle = 'rgba(240,251,255,' + (0.35 + rn() * 0.4) + ')'; g.lineWidth = 0.8 + rn() * 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { a += (rn() - 0.5) * 0.9; x += Math.cos(a) * 20; y += Math.sin(a) * 20; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.28)'; for (let i = 0; i < 4; i++) { g.save(); g.translate((rn() - 0.5) * 120, (rn() - 0.5) * 120); g.rotate(-0.7); g.fillRect(-26, -3, 52, 3 + rn() * 5); g.restore(); } g.restore();
    for (const p of P) { const r = 9 + rn() * 10, h = g.createRadialGradient(p[0] * 0.94, p[1] * 0.94, 1, p[0] * 0.94, p[1] * 0.94, r); h.addColorStop(0, 'rgba(240,249,253,.7)'); h.addColorStop(1, 'rgba(240,249,253,0)'); g.fillStyle = h; g.beginPath(); g.arc(p[0] * 0.94, p[1] * 0.94, r, 0, TAU); g.fill(); } }));
  return A;
}
/* the cable: SPK.pt = points from the gun to the harpoon, absolute heights in 2.5D */
const SUP_N = 16, SUP_PT = { x: new Float32Array(SUP_N + 1), y: new Float32Array(SUP_N + 1), z: new Float32Array(SUP_N + 1), g: new Float32Array(SUP_N + 1), shake: 0 };
function supRopePts(R) {
  const p = G.player, P = SUP_PT; let x0 = p.x + Math.cos(p.ang) * 27, y0 = p.y + Math.sin(p.ang) * 27, z0 = 0, z1 = R.z;
  if (V25.on) { const m = pl25Muzzle(p); x0 = m.x; y0 = m.y; z0 = groundZ(p.x, p.y) + m.z; } else z1 = 0;
  const ta = R.st === 'rock' || R.st === 'heavy' || R.st === 'small' ? (R.a ? Math.max(0, R.a.r - 4) : 2) : 9, x1 = R.x - Math.cos(R.ang) * ta, y1 = R.y - Math.sin(R.ang) * ta, D = Math.hypot(x1 - x0, y1 - y0) || 1;
  const taut = R.reel || R.st === 'small' || R.tug > 0 || (R.st === 'heavy' && R.hold - R.t < 1.5), sag = (taut ? 0.012 : R.st === 'fly' ? 0.03 : 0.075) * D, nx = -(y1 - y0) / D, ny = (x1 - x0) / D, wob = R.st === 'fly' ? 5 : taut ? 1.4 : R.st === 'back' ? 7 : 0;
  for (let i = 0; i <= SUP_N; i++) { const f = i / SUP_N, b = 4 * f * (1 - f), w = Math.sin(f * 15 - G.t * (taut ? 95 : 34)) * wob * b; P.x[i] = lerp(x0, x1, f) + nx * w; P.y[i] = lerp(y0, y1, f) + ny * w + (V25.on ? 0 : sag * b * 0.8); P.g[i] = groundZ(P.x[i], P.y[i]); P.z[i] = V25.on ? Math.max(P.g[i] + 1.5, lerp(z0, z1, f) - sag * b * 1.3) : 0; }
}
function supRopeLine(i0, i1, col, w, dy, sh) { const P = SUP_PT; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let i = i0; i <= i1; i++) { const x = P.x[i] + (sh ? 3 : 0), y = P.y[i] + v25Lift(sh ? P.g[i] : P.z[i]) + dy; if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
function supRopeSeg(i, R) { // two of the pieces, so soldiers, rocks and enemies in front of it hide it
  const j = Math.min(SUP_N, i + 2), hot = R.st === 'heavy' && R.hold - R.t < 1.5 && Math.sin(G.t * 30) > 0, k = V25.on ? 1 / V25.KY : 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  supRopeLine(i, j, 'rgba(26,15,8,.85)', 3.4, 0); supRopeLine(i, j, hot ? '#ff6a3a' : '#c4762c', 2, 0); supRopeLine(i, j, hot ? '#ffd0a0' : '#f0ae62', 0.7, -0.5 * k); ctx.lineCap = 'butt';
}
function supDart(R) { if (V25.on && pl25Hook(supDart25, R)) return; const im = supArt().dart, c = R.st === 'fly' || R.st === 'back' ? 0 : R.a ? Math.max(4, R.a.r * 0.75) : 5; ctx.save(); v25Up(ctx, R.x - Math.cos(R.ang) * c, R.y - Math.sin(R.ang) * c, V25.on ? R.z : 0); ctx.rotate(R.ang); ctx.drawImage(im, -13, -5, 26, 10); ctx.restore(); }
function supDart25(R) { if (!pl25Ok('sup-dart')) return false; const c = R.st === 'fly' || R.st === 'back' ? 0 : R.a ? Math.max(4, R.a.r * 0.75) : 5, gz = groundZ(R.x, R.y); pl25Begin(R.x - Math.cos(R.ang) * c, R.y - Math.sin(R.ang) * c, R.z - gz, gz); pl25Cell('sup-dart', pl25Yaw(R.ang, 32)); pl25End(); }
function supDiscDraw() {} // discs draw from the ground hook (2.5D: sorted) or the air hook (top-down)
function supDiscOne(b) {
  if (V25.on && pl25Hook(supDisc25, b)) return; const g = b.g, z = V25.on ? pl25ShotAbs(b) : 0;
  ctx.save(); if (!V25.on) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(b.x + 6, b.y + 9, 8, 0, TAU); ctx.fill(); } ctx.translate(b.x, b.y + v25Lift(z)); ctx.rotate(g.spin); ctx.drawImage(supArt().disc, -9.5, -9.5, 19, 19); ctx.restore();
}
function supDisc25(b) { if (!pl25Ok('sup-disc')) return false; const gz = groundZ(b.x, b.y); pl25Begin(b.x, b.y, pl25ShotAbs(b) - gz, gz); pl25Cell('sup-disc', Math.floor(b.g.spin * 8 / (TAU / 12)) & 7, 0, 0, 0, null, 1.25); pl25End(); }
function supLost25(q) { if (!pl25Ok('sup-disc')) return false; pl25Begin(q.x, q.y, 2); pl25Cell('sup-disc', Math.floor(q.a * 8) & 7, 0, 0, 0, null, 1.25); pl25End(); }
function supLostOne(q) {
  if (!(q.t > SUP_DISC.lie - 4 && Math.sin(G.t * 14) > 0.3) && !(V25.on && pl25Hook(supLost25, q))) { ctx.save(); ctx.translate(q.x, q.y + v25Lift(groundZ(q.x, q.y) + 2)); ctx.rotate(q.a); ctx.drawImage(supArt().disc, -9, -9, 18, 18); ctx.restore(); }
  if (PL25.shade) return; const k = 0.5 + 0.5 * Math.sin(G.t * 5); ctx.strokeStyle = 'rgba(255,194,90,' + (0.35 + 0.35 * k) + ')'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(q.x, q.y + v25Lift(groundZ(q.x, q.y)), 14 + k * 3, 0, TAU); ctx.stroke();
}
function supTrail(b) { // the arc it cut through the air
  const t = b.g.tr, n = t.length / 3; if (n < 2) return; const hot = b.g.n / SUP_DISC.bounces; ctx.lineCap = 'round';
  for (let i = 1; i < n; i++) { const f = i / n, j = i * 3; ctx.strokeStyle = 'rgba(255,' + Math.round(225 - 90 * hot) + ',' + Math.round(180 - 130 * hot) + ',' + (0.42 * f * f).toFixed(3) + ')'; ctx.lineWidth = 1.5 + 9 * f; ctx.beginPath(); ctx.moveTo(t[j - 3], t[j - 2] + v25Lift(t[j - 1])); ctx.lineTo(t[j], t[j + 1] + v25Lift(t[j + 2])); ctx.stroke(); }
  ctx.lineCap = 'butt';
}
function supIced(a) { // ice on an enemy: a shell when frozen, a rime ring that thickens while it is only cold
  if (V25.on && pl25Hook(supIced25, a)) return; const A = supArt(), k = a.r / 14 * (V25.on ? 1 : 1.2), full = a.supIce > 0, im = full ? A.body[a.supSd || 0] : A.rime, s = 42 * k, ga = ctx.globalAlpha;
  ctx.save(); v25Up(ctx, a.x, a.y, V25.on ? groundZ(a.x, a.y) + supLiftOf(a) * 0.6 : 0); if (!V25.on && a.d.fly) ctx.translate(0, -(a.h || 0)); ctx.globalAlpha = ga * (full ? (a.supIce < 0.7 && Math.sin(G.t * 40) > 0 ? 0.55 : 0.95) : clamp(a.supF * 1.1, 0, 0.9)); ctx.rotate(a.ang * 0.3); ctx.drawImage(im, -s / 2, -s / 2, s, s); ctx.restore();
}
function supIced25(a) {
  if (!pl25Ok('sup-ice')) return false; const full = a.supIce > 0, k = a.r / 14 * (full ? 1.12 : 1.05); pl25Begin(a.x, a.y, (a.z || 0) + (a.d.fly ? a.h || 0 : 0) - (full ? 1 : 0));
  PL25.a = full ? (a.supIce < 0.7 && Math.sin(G.t * 40) > 0 ? 0.45 : 0.68) : clamp(a.supF * 1.2, 0, 1); pl25Cell('sup-ice', full ? a.supSd || 0 : 3 + (a.r > 20 ? 1 : 0), 0, 0, 0, null, k); pl25End();
}
function supFilm(a) { // 2.5D: rime spreading over the back of a cold enemy that isn't frozen
  if (!pl25Ok('sup-ice')) return false; pl25Begin(a.x, a.y, (a.z || 0) + a.r * 0.35); PL25.a = clamp(a.supF, 0, 1) * 0.3; pl25Cell('sup-ice', a.supSd || 0, 0, 0, 0, null, a.r / 14 * 0.92); pl25End();
}
function supShardOne(s) { const c = Math.cos(s.a), n = Math.sin(s.a), y = s.y + v25Lift(groundZ(s.x, s.y) + s.h) - (V25.on ? 0 : s.h * 0.5), r = s.r; ctx.globalAlpha = Math.min(1, s.t * 3); ctx.fillStyle = s.c === 0 ? '#eefaff' : s.c === 1 ? '#a9dcf3' : '#7cbbdc'; ctx.beginPath(); ctx.moveTo(s.x + c * r * 1.5, y + n * r * 1.5); ctx.lineTo(s.x - n * r * 0.7, y + c * r * 0.7); ctx.lineTo(s.x - c * r, y - n * r); ctx.lineTo(s.x + n * r * 0.6, y - c * r * 0.6); ctx.fill(); ctx.globalAlpha = 1; }
gearOn('ground', vis => {
  if (SPK.ice.length) { const A = supArt(); for (let i = 0; i < SPK.ice.length; i++) { const q = SPK.ice[i]; if (!vis(q.x, q.y, q.r + 10)) continue; ctx.save(); ctx.translate(q.x, q.y + v25Lift(groundZ(q.x, q.y))); ctx.rotate(q.a); ctx.globalAlpha = Math.min(1, q.t / 1.5); const s = q.r * 2.2; ctx.drawImage(A.ice[i & 1], -s / 2, -s / 2, s, s); ctx.restore(); } }
  const R = SPK.rope;
  if (R) { supRopePts(R); ctx.lineCap = 'round'; supRopeLine(0, SUP_N, 'rgba(0,0,0,.32)', 3, V25.on ? 2 : 9, true); ctx.lineCap = 'butt'; }
  for (const q of SPK.lost) if (vis(q.x, q.y, 20)) v25Put(supLostOne, q);
  if (!V25.on) return;
  if (R) { const P = SUP_PT; for (let i = 0; i < SUP_N; i += 2) V25Q.add(v25Key(P.y[i + 1] + (i ? 1 : 3), P.z[i + 1] - P.g[i + 1]), supRopeSeg, i, R); V25Q.add(v25Key(R.y + (R.a ? R.a.r * 0.5 : 6), 8), supDart, R); }
  for (const b of SPK.out) if (b.on && vis(b.x, b.y, 20)) { V25Q.add(v25Key(b.y - 2, 20), supTrail, b); V25Q.add(v25Key(b.y + 3, 20), supDiscOne, b); }
  for (const a of SPK.cold) if (a.hp > 0 && a.supF > 0.12 && !a.under && vis(a.x, a.y, a.r * 3)) { if (a.supIce > 0) V25Q.add(v25Key(a.y + a.r * 0.55, a.z), supIced, a); else { V25Q.add(v25Key(a.y - 2, a.z), supIced, a); V25Q.add(v25Key(a.y + a.r * 0.55, a.z), supFilm, a); } }
  for (const s of SPK.shards) V25Q.add(v25Key(s.y, s.h), supShardOne, s);
});
gearOn('air', vis => {
  if (V25.on) { for (const a of SPK.cold) if (a.type === 'flyer' && a.hp > 0 && a.supF > 0.12 && vis(a.x, a.y, a.r * 3)) supIced(a); return; } // flyers draw after the queue
  for (const a of SPK.cold) if (a.hp > 0 && a.supF > 0.12 && !a.under && vis(a.x, a.y, a.r * 3)) supIced(a);
  const R = SPK.rope; if (R) { for (let i = 0; i < SUP_N; i += 2) supRopeSeg(i, R); supDart(R); }
  for (const b of SPK.out) if (b.on && vis(b.x, b.y, 20)) { supTrail(b); supDiscOne(b); }
  for (const s of SPK.shards) supShardOne(s);
});
gearOn('lights', (L, E, vis) => {
  for (const b of SPK.out) if (b.on && vis(b.x, b.y, 60)) { L(b.x, b.y, 60, '255,180,90', 0.5); E(b.x, b.y + v25Lift(V25.on ? pl25ShotAbs(b) : 0), 9, '255,170,70', 0.55); }
  for (const a of SPK.cold) if (a.supIce > 0 && a.hp > 0 && vis(a.x, a.y, 60)) L(a.x, a.y, a.r * 3.4, '150,215,255', 0.35);
});

/* what the weapon can do right now, next to the crosshair (screen space) */
function supLabel(t, col, x, y) { ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }
function supRopeSpot(p, d) { // what a shot would hook: { a } an enemy, { x, y } a rock, or null
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), z = groundZ(p.x, p.y) + (p.z || 0) + 20, w = G.world; let best = d.range + 20, a0 = null;
  for (const a of G.aliens) { if (!supLive(a)) continue; const dx = a.x - p.x, dy = a.y - p.y, t = dx * ca + dy * sa; if (t < 0 || t > best || Math.abs(dx * sa - dy * ca) > a.r + 3) continue; best = t; a0 = a; }
  for (let s = 24; s < best; s += 9) { const x = p.x + ca * s, y = p.y + sa * s; if (x < 5 || y < 5 || x > w.W - 5 || y > w.H - 5) return null; if (rockHit(x, y, 0) || (w.h25 && h25At(x, y) > z)) return { x, y, a: null }; }
  return a0 ? { x: a0.x, y: a0.y, a: a0 } : null;
}
function supScreen(p) {
  if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.state !== 'play') return;
  const w = curWeapon(), d = w.def, x = mouse.sx, y = mouse.sy + 58; ctx.save();
  if (w.id === 'harpoon' && !G.menu.open && !G.menu.ready) {
    const R = SPK.rope;
    if (R && (R.st === 'heavy' || R.st === 'rock')) {
      if (R.st === 'heavy') { const f = clamp(1 - R.t / R.hold, 0, 1); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(mouse.sx, mouse.sy, 24, 0, TAU); ctx.stroke(); ctx.strokeStyle = f < 0.25 ? '#ff5a4a' : '#ffb35a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mouse.sx, mouse.sy, 24, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke(); }
      supLabel(R.reel ? 'WINCH' : 'HOLD FIRE: PULL YOURSELF IN', '#ffd08a', x, y);
    } else if (!R && w.ammo > 0 && !(p.reloadT > 0)) { const s = supRopeSpot(p, d);
      if (s) { const sx = w2sx(s.x), sy = w2sy(s.y, V25.on ? groundZ(s.x, s.y) + 14 : 0), r = Math.max(9, (s.a ? s.a.r + 6 : 9) * SCALE), big = s.a && supHeavy(s.a), c = !s.a ? '#9fd8ff' : big ? '#ffb35a' : '#fff3c9'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 4; for (let k = 0; k < 2; k++) { ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + Math.PI / 6; ctx.moveTo(sx + Math.cos(a - 0.45) * r, sy + Math.sin(a - 0.45) * r); ctx.arc(sx, sy, r, a - 0.45, a + 0.45); } ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 2; } supLabel(!s.a ? 'GRAPPLE' : big ? 'HOLD' : 'REEL IN', c, sx, sy + r + 15); }
    } else if (!w.ammo && !w.mags && !R) supLabel('NO HARPOONS', '#ff5a4a', x, y);
  }
  for (const b of SPK.out) { if (!b.on || !(b.g.back || b.g.n)) continue; const dx = b.x - p.x, dy = b.y - p.y, D = Math.hypot(dx, dy); if (D > 420 || b.vx * dx + b.vy * dy > 0) continue; // coming back: where from, and are you facing it?
    const a = Math.atan2(dy, dx), ok = Math.abs(angDiff(p.ang, a)) < SUP_DISC.arc, px = w2sx(p.x), py = w2sy(p.y, V25.on ? groundZ(p.x, p.y) + 16 : 0), r = 40 * SCALE, k = V25.on ? V25.KY : 1, c = ok ? '#9dff8a' : '#ff6a4a';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.45)'; for (let j = 0; j < 2; j++) { ctx.beginPath(); for (let i = 0; i <= 8; i++) { const t = a + (i / 8 - 0.5) * 0.9; ctx[i ? 'lineTo' : 'moveTo'](px + Math.cos(t) * r, py + Math.sin(t) * r * k); } ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = c; }
    if (D < 300) supLabel(ok ? 'CATCH' : 'TURN TO CATCH', c, px + Math.cos(a) * (r + 22), py + Math.sin(a) * (r + 22) * k + 4); }
  if (SPK.caught > G.t - 0.5) supLabel('CAUGHT +1', '#9dff8a', x, y);
  if (SPK.cold.length) for (const a of SPK.cold) if (a.supIce > 0 && a.hp > 0 && d2(a.x, a.y, p.x, p.y) < (a.r + p.r + 44) ** 2) { supLabel('V SHATTER', '#c9efff', w2sx(a.x), w2sy(a.y, V25.on ? groundZ(a.x, a.y) + supLiftOf(a) + a.r : a.r + 8)); break; }
  ctx.restore();
}
gearOn('screen', supScreen);
function supCryoHud(p, w, d) {
  const rel = p.reloadT > 0, f = rel ? 1 - p.reloadT / (p.reloadMax || d.reload) : w.ammo / d.mag; let pips = '<em class="w2n">TANKS</em>';
  for (let i = 0; i < d.maxMags; i++) pips += '<i class="sk' + (i < w.mags ? ' on' : '') + '"></i>';
  HUD.set('roundTxt', 'html', rel ? '<span class="rl">NEW TANK</span>' : '<b class="' + (w.ammo === 0 ? 'empty' : f <= 0.25 ? 'lowa' : '') + '">' + Math.ceil(f * 100) + '</b><small>% COLD</small>');
  HUD.set('magPips', 'html', pips + (w.mags === 0 && f <= 0.25 && !rel ? '<span class="noammo">NO SPARE TANKS</span>' : '')); HUD.set('ammoFill', 'width', (clamp(f, 0, 1) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', 'w-bar' + (rel ? ' rel' : f <= 0.25 ? ' low' : ''));
}
