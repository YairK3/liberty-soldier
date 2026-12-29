/* 2.5D soldier (hook: top of drawPlayer and drawDeadSoldier in 09-render). Legs walk the way he moves, the body aims; gun, pack and cape
   are atlases of their own, baked with the body in front of them cut out, so they go over it. Files and frames: tools/bake/NOTES-p25.md. */
const SOL25 = { turn: 13, twist: 0.95 }; // leg turn rate (rad/s); how far the body twists at rest before the feet follow
const SOL25_CAPE = ['kit-cape0', 'kit-cape1', 'kit-cape2', 'kit-cape3', 'kit-cape4'];
const SOL25_N = new Map(); // atlas names, so nothing is joined per frame
function sol25Name(a, b, c) { const k = a + b + c; let n = SOL25_N.get(k); if (!n) SOL25_N.set(k, n = a + b + '-' + c); return n; }
function sol25Gun(w) { const id = 'gun-' + (w ? w.id : 'rifle'); return PL25.at[id] ? id : w && w.def.side ? 'gun-pistol' : 'gun-rifle'; }
function sol25Z(p) { return G.world.h25 ? p.z || 0 : p.z > 0 ? p.z : jumpArc(p) * 60; } // real height on maps that have it (04k), else a drawn arc
function sol25Lie(p) { return p.diveT > 0 || p.proneT > 0 || p.ragT > 0; }
/* the muzzle of the gun in hand: world x, y and height above the ground (shared object) */
const SOL25_M = { x: 0, y: 0, z: 0 };
function pl25Muzzle(p) {
  const M = SOL25_M, m = PL25.ready && PL25.meta[sol25Gun(curWeapon())], q = m && m.muzzle || [38, 5, 37], a = p.ang, lie = sol25Lie(p), fx = q[0] - (lie ? 8 : 0), bx = lie ? 21.5 : 0, ba = lie ? p.diveA : 0; // lying down the gun turns about his shoulder
  M.x = p.x + Math.cos(ba) * bx + Math.cos(a) * fx - Math.sin(a) * q[1]; M.y = p.y + Math.sin(ba) * bx + Math.sin(a) * fx + Math.cos(a) * q[1]; M.z = q[2] - (lie ? 29 : 0) + sol25Z(p); return M;
}
/* enemy bolts start b.mz above their path, at the drawn muzzle, and join it within 170 units (07s-tithe25) */
function pl25FoeLift(b) { return b.from === 1 && b.mz ? b.mz * Math.max(0, 1 - Math.hypot(b.vx, b.vy) * (b.max - b.life) / 170) : 0; }
/* how high one of the player's shots flies: it leaves the muzzle at gun height and comes down to the aiming height within 170 units */
function pl25ShotZ(b) {
  if (!PL25.on || b.z !== undefined || b.from === 1) return b.z === undefined ? V25.AIM_Z + pl25FoeLift(b) : b.z;
  const p = G.player, mz = pl25MachShotZ(p, b), h0 = mz || (sol25Lie(p) ? 8 + sol25Z(p) : 37 + sol25Z(p)), d = Math.hypot(b.vx, b.vy) * (b.max - b.life) + (mz ? 0 : 20); // machines and turrets: 07p-machines25
  return V25.AIM_Z + (h0 - V25.AIM_Z) * Math.max(0, 1 - d / 170);
}
/* the absolute height to draw a shot at; on maps with heights it has a real one, and only the player's own start at his drawn muzzle */
function pl25ShotAbs(b) {
  const z = pl25ShotZ(b); if (!G.world.h25 || b.az === undefined) return groundZ(b.x, b.y) + z;
  return b.from === 0 ? b.az + Math.max(0, z - V25.AIM_Z) * 0.7 : b.az + pl25FoeLift(b);
}
/* legs: heading, gait and phase from the ground really covered; planted at rest until the body has turned too far */
function sol25Legs(p) {
  const L = p.l25 || (p.l25 = { a: p.ang, ph: 0, t: G.t, shuf: 0, cape: 0, g: 'stand' }), dt = clamp(G.t - L.t, 0, 0.05); L.t = G.t;
  if (p.mvPlant > 0 && L.g !== 'stand') { L.ph = movePlantPh(L.ph, 0, dt); return L; } // a foot dug in (04n-move)
  const gv = moveVel(p), sp = Math.hypot(gv.x, gv.y), mv = sp > 14; let tgt = L.a, dir = 1;
  if (mv) { tgt = Math.atan2(gv.y, gv.x); if (Math.abs(sol2AngD(tgt, p.ang)) > 1.9) { tgt += Math.PI; dir = -1; } } // back-pedalling
  else if (Math.abs(sol2AngD(p.ang, L.a)) > SOL25.twist) { tgt = p.ang; L.shuf = 0.22; } else if (L.shuf > 0) tgt = p.ang;
  const d = sol2AngD(tgt, L.a), st = SOL25.turn * dt; L.a += Math.abs(d) < st ? d : Math.sign(d) * st;
  L.g = mv ? (sp > 205 || (p.sprint && sp > 170) ? 'sprint' : sp > 95 ? 'run' : 'walk') : L.shuf > 0 ? 'walk' : 'stand';
  const M = PL25.meta[sol25Name('sol-legs-', L.g, sol25Wt())];
  if (mv) L.ph += dir * sp * dt / ((M && M.cycle) || 60); else if (L.shuf > 0) { L.shuf -= dt; L.ph += dt * 2.6; }
  L.ph -= Math.floor(L.ph);
  L.cape += ((mv ? clamp(sp / 62, 0.6, 4) : 0.25) - L.cape) * (1 - Math.exp(-dt * 7)); // the cape lifts with speed
  return L;
}
/* his armour's weight, or while its atlases are still loading (armour swapped since the last mission) one that is there */
function sol25Wt() { const wt = PL25_WT[armour().wt] || 'm'; if (sol25Has(wt)) return wt; for (const o of ['m', 'l', 'h']) if (o !== wt && sol25In(o)) return o; return wt; }
function sol25Has(wt) { let ok = true; for (const n of SOL25_NEED) if (!pl25Ok(n + wt)) ok = false; return ok; }
function sol25In(wt) { const A = PL25.at['sol-pistol-' + wt]; return !!(A && PAINT.img[A.f.c]) && sol25Has(wt); } // never starts a load
const SOL25_NEED = ['sol-pistol-', // the other poses only load with a gun that needs them (pl25Use)
  'sol-legs-walk-', 'sol-legs-run-', 'sol-legs-sprint-', 'sol-legs-stand-', 'sol-prone-', 'sol-dead-'];
function pl25Soldier(p) {
  const w = curWeapon(), d = w.def, wt = sol25Wt(), gun = sol25Gun(w), swing = p.swing > 0, lie = sol25Lie(p), mg = PL25.meta[gun] || {}, col = armourTrim();
  const body = lie ? 'sol-prone-' + wt : sol25Name('sol-', swing ? 'pistol' : mg.pose || 'rifle', wt), L = sol25Legs(p), legs = sol25Name('sol-legs-', L.g, wt);
  if (!pl25Ok(body, gun) || (!lie && !pl25Ok(legs))) return false;
  if (!PL25.shade) { sol25Laser(p); PL25.solT = G.t; }
  const z = sol25Z(p), rag = p.ragT > 0 && !G.world.h25 ? Math.sin((1 - p.ragT / 0.6) * Math.PI) * 26 : 0, dive = p.diveT > 0 ? diveLift(p) : 0, climb = p.climbT > 0 ? Math.sin(p.climbT / 0.4 * Math.PI) * 16 : 0;
  const po = feelPose(p), pf = po.f, ps = po.s, pgf = po.gf, pgr = Math.round(po.gr / TAU * 32), ra = (p.ragT > 0 ? p.ragAng : lie ? p.diveA : p.ang) + po.r, pz = po.z, i = pl25Yaw(ra, 32), a = i / 32 * TAU, ca = Math.cos(a), sa = Math.sin(a), P = PL25;
  pl25Begin(p.x + ca * pf - sa * ps, p.y + sa * pf + ca * ps, z + rag + dive + climb + pz); // the pose: recoil, lean, swing (04n-feel)
  if (p.inv > 0 && Math.sin(G.t * 30) > 0) P.fl = 0.4;
  const rk = d.rate ? clamp((p.fireT - d.rate + 0.06) / 0.06, 0, 1) : 0, kick = rk * (1 + (d.recoil || 1) * 0.4), rl = p.reloadT > 0 ? Math.sin((1 - p.reloadT / (p.reloadMax || d.reload)) * Math.PI) : 0;
  if (lie) { // on his front, the gun ahead of him
    const c = Math.cos(ra), s = Math.sin(ra); P.a = 1; pl25Cell(body, i, 0, 0, 0, col);
    if (!P.shade && !(p.ragT > 0)) { const gi = (i + pgr + 64) % 32, g = gi / 32 * TAU; pl25Cell(gun, gi, c * 21.5 - Math.cos(g) * (8 + kick), s * 21.5 - Math.sin(g) * (8 + kick), -29); } // it turns about his shoulder, to where he aims
    pl25End(); if (!P.shade) sol25Pack(p, z); return true;
  }
  const ml = moveLegs(p), mlx = -ml.x, mly = -ml.y; // the feet stay put under the lean
  const nL = 16, F = L.g === 'stand' ? 0 : Math.floor(L.ph * 8 + 0.5) % 8, li = F * nL + pl25Yaw(L.a, nL), mL = P.meta[legs], limp = p.inj && p.inj.leg && L.g !== 'stand' ? Math.max(0, Math.sin(L.ph * TAU)) * 1.6 : 0;
  const bob = (L.g === 'stand' ? Math.sin(G.t * 2) * 0.25 - 0.3 : mL.bob ? mL.bob[F] : 0) - limp, bx = -ca * kick * 0.3, by = -sa * kick * 0.3;
  if (P.shade) { P.a = 0.8; pl25Cell(legs, li, mlx, mly, 0); P.a = 0.75; pl25Cell(body, i, bx, by, bob); pl25End(); sol25Pack(p, z); return true; }
  const front = sa > 0.05, cape = () => { const f = clamp(L.cape + Math.sin(G.t * (3 + L.cape * 3)) * (0.18 + L.cape * 0.14), 0, 4), f0 = Math.floor(f), t = f - f0, n0 = SOL25_CAPE[f0]; if (pl25Ok(n0)) pl25Cell(n0, i, bx, by, bob, col);
    if (t > 0.05 && f0 < 4 && pl25Ok(SOL25_CAPE[f0 + 1])) { const q = P.a; P.a = q * t; P.nh = false; pl25Cell(SOL25_CAPE[f0 + 1], i, bx, by, bob, col); P.a = q; P.nh = true; } };
  const pack = () => { const cr = carrying(), id = cr === G.world.blackbox && cr ? 'blackbox' : p.pack ? p.pack.id : 'field', n = 'kit-pack-' + id; if (pl25Ok(n)) pl25Cell(n, i, bx, by, bob, col);
    if (cr && cr !== G.world.blackbox) { const o = cr.shell ? 'prop-shell' : 'obj-core'; if (pl25Ok(o)) pl25Cell(o, cr.shell ? pl25Yaw(a + Math.PI / 2, 16) : Math.floor(G.t * 6) % 8, bx - ca * 15, by - sa * 15, bob + (cr.shell ? 36 : 22), null, cr.shell ? 1 : 0.85); } };
  if (front) { cape(); pack(); } // facing the camera: what hangs on his back is behind him
  pl25Cell(legs, li, mlx, mly, 0, col); pl25Cell(body, i, bx, by, bob, col);
  const drawGun = () => { // recoil slides it back into the shoulder, a reload dips it and swings the muzzle off line
    if (swing) { sol25Melee(p, a, bob); return; }
    const gi = (i + (rl > 0.1 ? Math.round(rl * 1.6) : 0) + pgr + 64) % 32; pl25Cell(gun, gi, ca * (pgf - kick * 1.6), sa * (pgf - kick * 1.6), bob - rl * 2.6); };
  if (!front) { drawGun(); cape(); pack(); } else drawGun();
  if (p.pack && p.pack.id === 'pavise' && pl25Ok('kit-pavise')) { P.fl = p.pack.hitT > 0 ? 0.6 : 0; if (p.pack.sh > 0) pl25Cell('kit-pavise', i, bx, by, bob, col); P.fl = 0; }
  if (p.pack && p.pack.id === 'jump' && p.jumpT > 0) sol25Flames(a, bob);
  if (CM.ready && pl25Ok('kit-beacon')) pl25Cell('kit-beacon', 0, ca * 12 + sa * 10, sa * 12 - ca * 10, bob + 33, 'rgb(' + catRgb(CM.ready) + ')', 0.7); // the beacon in his off hand
  pl25End(); sol25Pack(p, z); return true;
}
/* red sight line: from the real muzzle down to the aiming height */
function sol25Laser(p) {
  if (G.state === 'wing' || p.emp) return; const t = aimPoint(attLaser()), gz = groundZ(p.x, p.y), M = pl25Muzzle(p), mx = M.x, my = M.y + v25Lift(gz + M.z), ty = t.y + v25Lift(gz + V25.AIM_Z);
  if ((t.x - mx) * Math.cos(p.ang) + (t.y - M.y) * Math.sin(p.ang) < 4) return; // aiming closer than the muzzle
  const g = ctx.createLinearGradient(mx, my, t.x, ty); g.addColorStop(0, 'rgba(255,60,40,.4)'); g.addColorStop(0.7, 'rgba(255,60,40,.3)'); g.addColorStop(1, 'rgba(255,60,40,0)');
  ctx.strokeStyle = g; ctx.lineWidth = 1.2 / SCALE; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(t.x, ty); ctx.stroke();
  ctx.fillStyle = 'rgba(255,70,50,.85)'; ctx.beginPath(); ctx.ellipse(t.x, ty, 3.6 / SCALE, 3.6 / SCALE / V25.KY, 0, 0, TAU); ctx.fill();
}
function sol25Melee(p, a, bob) { // a knife slash or a punch across his front, in the plane of his chest
  const k = 1 - p.swing / 0.2, side = p.swingSide, fist = SAVE.melee === 'fists', q = fist ? a : a + side * (1.8 * k - 0.9), R = fist ? 12 + Math.sin(k * Math.PI) * 14 : 20, z = 36 + bob;
  if (!fist && pl25Ok('gun-knife')) pl25Cell('gun-knife', pl25Yaw(q, 32), Math.cos(q) * R, Math.sin(q) * R, bob);
  const y0 = -(z + PL25.z) * V25.KZ, r0 = fist ? 20 + k * 8 : 36, s0 = fist ? a - 0.45 : Math.min(a - 0.9 * side, q), s1 = fist ? a + 0.45 : Math.max(a - 0.9 * side, q);
  ctx.strokeStyle = 'rgba(230,245,255,' + (1 - k) * 0.7 + ')'; ctx.lineWidth = fist ? 2 : 3.5; ctx.beginPath(); ctx.ellipse(0, y0, r0, r0 * V25.KY, 0, s0, s1); ctx.stroke();
}
function sol25Flames(a, bob) {
  const N = PL25.meta['kit-pack-jump']; const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  for (const m of (N && N.nozzles) || [[-14.3, 6.6, 26], [-14.3, -6.6, 26]]) { const q = pl25At(a, m), x = q.x, y = q.y - bob * V25.KZ, l = 22 + Math.random() * 14, g = ctx.createLinearGradient(x, y, x, y + l);
    g.addColorStop(0, 'rgba(255,240,190,.95)'); g.addColorStop(0.35, 'rgba(255,160,60,.75)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 3.2, y); ctx.quadraticCurveTo(x - 3.6, y + l * 0.5, x, y + l); ctx.quadraticCurveTo(x + 3.6, y + l * 0.5, x + 3.2, y); ctx.closePath(); ctx.fill(); }
  ctx.globalCompositeOperation = go;
}
/* what floats round him: the guard dog and the shield bubble */
function sol25Pack(p, z) {
  const k = p.pack; if (!k) return;
  if (k.id === 'dog' && pl25Ok('kit-dog')) { const x = p.x + Math.cos(k.dogA) * 34, y = p.y + Math.sin(k.dogA) * 34, a = k.target ? Math.atan2(k.target.y - y, k.target.x - x) : k.dogA + Math.PI / 2;
    pl25Begin(x, y, 6 + Math.sin(G.t * 3) * 2); if (k.ammo <= 0) PL25.ga = 0.2; pl25Cell('kit-dog', pl25Yaw(a, 32), 0, 0, 0); pl25End(); }
  if (k.id === 'shieldpack' && k.sh > 0 && !PL25.shade) { const f = k.sh / k.maxSh, hit = k.hitT > 0; pl25Begin(p.x, p.y, z); const y = -(z + 28) * V25.KZ, R = 36;
    const g = ctx.createRadialGradient(-8, y - 12, 4, 0, y, R); g.addColorStop(0, 'rgba(110,200,255,.02)'); g.addColorStop(0.72, 'rgba(110,200,255,' + (0.05 + 0.05 * f + (hit ? 0.12 : 0)) + ')'); g.addColorStop(1, 'rgba(150,220,255,' + (0.22 + 0.2 * f + (hit ? 0.35 : 0)) + ')');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, y, R, 0, TAU); ctx.fill(); ctx.strokeStyle = hit ? 'rgba(220,245,255,.9)' : 'rgba(130,210,255,' + (0.25 + 0.3 * f) + ')'; ctx.lineWidth = hit ? 2 : 1; ctx.stroke(); pl25End(); }
}
function pl25Dead(p) {
  const n = 'sol-dead-' + sol25Wt(); if (!pl25Ok(n)) return false; const k = Math.min(1, (G.t - p.deadT) / 0.25);
  pl25Begin(p.deadX, p.deadY, 0); PL25.a = 0.4 + 0.6 * k; PL25.ga = 0.3; pl25Cell(n, pl25Yaw(p.deadAng, 16), 0, 0, 0, armourTrim()); pl25End();
}
pl25Shadows('drawPlayer');
