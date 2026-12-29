'use strict';
/* ===================== gear pack: packs (docs/gear-kit.md) =====================
   cloakpack  Mantle Cloak  X: nearly invisible for up to 6 s. Hunters lose you and search the spot where you vanished. Shooting, throwing or
              melee ends it, and that first hit counts as an ambush. Sprinting burns it faster. Full again after 20 s.
   rackpack   Hornet Rack   8 small missiles in 4 volleys. X sends two at the most dangerous enemies near the cursor. Only a Resupply refills it.
   hoverpack  Heron Wing    hold X: hover about 45 units up for 3 s, over water, mud, low rocks, gaps and cliffs (2.5D). Small enemies can't
              reach you there, heavies, flyers and everything that shoots can. Fuel comes back on the ground.
   How hovering works: while it is on, `k.on` is true, moveOnFoot (12-controls) hands the step to gpkHoverMove, and p.jumpT stays above 0
   between frames, so everything that spares a jumping soldier (terrain, bile, walls, E, dives) spares him too, and both views lift him.
   gpkTick clears p.jumpT at the start of his update, so he can walk, shoot and reload in the air. On maps with heights p.z is the real height.
   Menus, icons, previews and the drawing wrappers: 13-packs.js. Models: tools/bake/p25/g-packs.js. */
const GPK = {
  cloak: { t: 6, eng: 2, back: 20, min: 2, sprint: 1.8, sight: 0.14, touch: 16, ambush: 1.5, ambT: 1.4 },
  rack: { near: 190, range: 720, cd: 1.1, speed: 420, noise: 420, blast: { r: 46, dmg: 130 }, impact: 340, ipen: 4 },
  hover: { t: 3, eng: 1, back: 7, wait: 0.6, min: 0.4, z: 45, up: 95, rise: 150, sink: 75, fall: 115, speed: 0.85, spread: 1.8, low: 46, noise: 170 },
  vid: 0, marks: [], markT: 0,
};
Object.assign(PACKS, {
  cloakpack: { name: 'Mantle Cloak', short: 'CLOAK', col: '#3c3950', use: gpkCloakUse, tick: gpkCloakTick, draw: gpkDrawCloak, drop: gpkDrop, drop25: ['gpk-drop', 0],
    txt: k => k.on ? '<b>CLOAKED</b> ' + k.left.toFixed(1) : gpkCloakReady(k) ? '<kbd>X</kbd> CLOAK' + (k.left < gpkCloakMax() - 0.05 ? ' ' + Math.round(k.left / gpkCloakMax() * 100) + '%' : '') : '<u>' + Math.round((k.left || 0) / gpkCloakMax() * 100) + '%</u>' },
  rackpack: { name: 'Hornet Rack', short: 'RACK', charges: 4, col: '#4f5a3c', use: gpkRackUse, tick: gpkRackTick, draw: gpkDrawRack, drop: gpkDrop, drop25: ['gpk-drop', 1],
    txt: k => k.charges > 0 ? '<kbd>X</kbd> RACK ' + k.charges * 2 : '<u>RACK 0</u>' },
  hoverpack: { name: 'Heron Wing', short: 'WING', col: '#8d979b', use: gpkHoverUse, tick: gpkHoverTick, draw: gpkDrawWing, drop: gpkDrop, drop25: ['gpk-drop', 2],
    txt: k => { const f = Math.round((k.fuel == null ? 1 : k.fuel / gpkFuelMax()) * 100); return k.on || k.fuel == null || k.fuel >= GPK.hover.min ? '<kbd>X</kbd> HOLD ' + f + '%' : '<u>FUEL ' + f + '%</u>'; } },
});
gearCallins([
  { id: 'cloakpack', name: 'Mantle Cloak', code: 'DUDLR', cd: 120, delay: 1.5, kind: 'pod', pod: 'cloakpack', icon: 'cloakpack', cat: 'pack', tint: '#4fc3ff', desc: 'X: nearly invisible for 6 s. Hunters lose you. Attacking ends it, and the first hit is an ambush.' },
  { id: 'rackpack', name: 'Hornet Rack', code: 'DULUD', cd: 120, delay: 1.5, kind: 'pod', pod: 'rackpack', icon: 'rackpack', cat: 'pack', tint: '#4fc3ff', desc: 'X: two guided missiles at the most dangerous enemies near your cursor. 8 missiles, refilled by a Resupply.' },
  { id: 'hoverpack', name: 'Heron Wing', code: 'DUUDR', cd: 100, delay: 1.5, kind: 'pod', pod: 'hoverpack', icon: 'hoverpack', cat: 'pack', tint: '#4fc3ff', desc: 'Hold X to hover for 3 s, over water, low rocks and cliffs. You can shoot in the air, less accurately.' },
], { cloakpack: { c: 10, r: 2 }, rackpack: { c: 9, r: 1 }, hoverpack: { c: 8, r: 1 } });
GEAR.sets.push('g-packs');
GEAR.sheets.push(() => { const L = SAVE.loadout || [], a = []; if (L.includes('cloakpack') || L.includes('rackpack') || L.includes('hoverpack')) a.push('gpk-drop'); if (L.includes('rackpack')) a.push('fld-shell'); return a; });
function gpkEng() { return hasModule('engineering', 2); }
function gpkWorn(id) { const p = G.player, k = p && p.pack; return k && k.id === id ? k : null; }
function gpkSeat(p) { return !!(p.mech || p.car || p.emp); }

/* ---------- Mantle Cloak ---------- */
function gpkCloakMax() { return GPK.cloak.t + (gpkEng() ? GPK.cloak.eng : 0); }
function gpkCloakReady(k) { return k.left == null || k.left >= GPK.cloak.min; }
function gpkCloaked() { const k = gpkWorn('cloakpack'); return k && k.on && !G.player.dead ? k : null; }
/* how much of him shows, 0..1 (1 = all of him), eased by the tick */
function gpkVis(p) { const k = p.pack; return k && k.id === 'cloakpack' && k.vis != null && !p.dead ? k.vis : 1; }
function gpkCloakUse(p, k) {
  if (k.on) { gpkCloakEnd(p, k); return; }
  if (gpkSeat(p)) return;
  if (k.left == null) k.left = gpkCloakMax();
  if (!gpkCloakReady(k)) { AU.play('err'); msg('Cloak recharging', '#b9a4ff'); return; }
  k.on = true; k.vid = ++GPK.vid; k.x = p.x; k.y = p.y; gpkCloakWatch(p, k);
  AU.play('blink', 0, p.x, p.y); burst(p.x, p.y, 10, '#a88cff', 110, 0.4, 2); addLight(p.x, p.y, 130, '150,110,255', 0.2, 0.8);
}
function gpkCloakWatch(p, k) { const w = curWeapon(); k.w0 = w; k.a0 = w.ammo; k.h0 = w.heat || 0; k.n0 = p.nades; k.s0 = G.shots; }
function gpkCloakActed(p, k) { const w = curWeapon(); return p.swing > 0 || G.shots !== k.s0 || p.nades < k.n0 || (w === k.w0 && (w.ammo < k.a0 || (w.heat || 0) > k.h0 + 0.001)); }
function gpkCloakEnd(p, k, attack) {
  k.on = false; k.wait = 0.5; k.ambT = !attack ? 0 : k.hitAt > G.time - 0.1 ? G.time + 0.05 : G.time + GPK.cloak.ambT; k.hitAt = 0; // one that landed in the same frame has had its bonus
  for (const a of G.aliens) if (a.gpkS) { a.gpkS = 0; a.spotted = false; }
  AU.play('cshup', 0, p.x, p.y); if (!attack) burst(p.x, p.y, 6, '#a88cff', 80, 0.35, 2);
}
function gpkCloakTick(p, k, dt) {
  const C = GPK.cloak, max = gpkCloakMax();
  if (k.left == null) k.left = max;
  if (k.on && (k.seen == null || G.time - k.seen > 0.3)) k.on = false; // it lay on the ground in the meantime
  k.seen = G.time; k.vis = k.vis == null ? 1 : k.vis + clamp((k.on ? 0 : 1) - k.vis, -dt * 4, dt * 5);
  if (!k.on) { k.wait = Math.max(0, (k.wait || 0) - dt); if (k.wait <= 0) k.left = Math.min(max, k.left + dt * max / C.back); return; }
  if (gpkCloakActed(p, k)) { gpkCloakEnd(p, k, true); return; }
  if (gpkSeat(p) || p.ragT > 0) { gpkCloakEnd(p, k); return; }
  gpkCloakWatch(p, k);
  k.left -= dt * (p.sprint ? C.sprint : 1);
  if (k.left <= 0) { k.left = 0; gpkCloakEnd(p, k); msg('Cloak spent', '#b9a4ff'); return; }
  gpkCloakBlind(p, k, dt);
  if (Math.random() < dt * 7) part(p.x + rand(-9, 9), p.y + rand(-14, 6), rand(-8, 8), rand(-26, -8), 0.45, 1.5, '#a88cff', 0.95);
}
/* everyone hunting him loses sight (unless they bump into him) and goes to the place where he vanished. The Cantor and the colossi don't care. */
function gpkCloakBlind(p, k, dt) {
  for (const a of G.aliens) {
    if (a.hp <= 0 || !a.aggro || a.colo || a.alpha || a.tut) continue;
    if (d2(a.x, a.y, p.x, p.y) < (a.r + p.r + GPK.cloak.touch) ** 2) continue;
    if (a.gpkV !== k.vid) { a.gpkV = k.vid; a.lastX = k.x + rand(-45, 45); a.lastY = k.y + rand(-45, 45); if (!a.spotted && (a.d.fly || a.d.under)) { a.spotted = true; a.gpkS = 1; } }
    a.los = a.mlos = false; a.losT = a.mlosT = 0.3;
    if (a.gpkS) a.unseen = 0; else if (a.spotted) a.unseen = (a.unseen || 0) + dt; // spotted ones give up in half the usual time; attack waves keep searching
  }
  for (const q of G.world.outposts || []) if (q.k === 'watch') { q.losT = 0.2; q.seen = false; }
}
gearOn('sight', () => gpkCloaked() ? GPK.cloak.sight : 1);
gearOn('dealt', (a, pen, quiet) => { // the shot that broke the cloak
  const k = gpkWorn('cloakpack'); if (!k || (!k.ambT && !k.on) || quiet || pen == null || G.ally || !a.aggro || a.colo) return 1;
  if (k.on) { if (!gpkCloakActed(G.player, k)) return 1; k.hitAt = G.time; COMBAT.event(a, 'ambush'); return GPK.cloak.ambush; } // point blank: hit before the tick saw the shot
  if (G.time > k.ambT) { k.ambT = 0; return 1; }
  k.ambT = Math.min(k.ambT, G.time + 0.02); COMBAT.event(a, 'ambush'); return GPK.cloak.ambush; // every pellet and blast hit of that moment counts
});

/* ---------- Hornet Rack ---------- */
function gpkDanger(a) { return lanceScore(a) + (a.aggro ? 260 : 0) + (a.calling > 0 ? 900 : 0) + (a.d.keep || a.type === 'levy' ? 150 : 0); }
/* up to two targets, the most dangerous first */
function gpkRackPick(p, out) {
  const R = GPK.rack, m = screenToWorld(mouse.sx, mouse.sy); let a1 = null, a2 = null, s1 = -1, s2 = -1;
  queryAliens(m.x, m.y, R.near + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under || a.tut) continue;
    const dm = Math.sqrt(d2(a.x, a.y, m.x, m.y)); if (dm > R.near + a.r || d2(a.x, a.y, p.x, p.y) > R.range * R.range) continue;
    const s = gpkDanger(a) - dm * 0.6; if (s <= s2) continue;
    if (!lineOfSight(p.x, p.y, a.x, a.y)) continue;
    if (s > s1) { a2 = a1; s2 = s1; a1 = a; s1 = s; } else { a2 = a; s2 = s; }
  }
  out.length = 0; if (a1) out.push(a1); if (a2) out.push(a2); return out;
}
function gpkRackUse(p, k) {
  if (gpkSeat(p) || k.cd > 0) return;
  if (k.charges <= 0) { msg('Hornet Rack empty: call a Resupply', '#ff9a3a'); AU.play('err'); return; }
  const T = gpkRackPick(p, []);
  if (!T.length) { msg('No target near the cursor', '#ff9a3a'); AU.play('err'); return; }
  k.charges--; k.cd = GPK.rack.cd;
  gpkMissile(p, T[0], -1); const t2 = T[1] || T[0];
  ARS.later.push({ t: 0.12, fn: () => { if (!p.dead) gpkMissile(p, t2, 1); } });
  recordNoise(GPK.rack.noise * (hasModule('scramblers', 3) ? 0.7 : 1), p);
  if (!k.charges) msg('Hornet Rack: last missiles away', '#ff9a3a');
}
function gpkMissile(p, tgt, side) {
  const R = GPK.rack, ca = Math.cos(p.ang), sa = Math.sin(p.ang), x = p.x - sa * side * 12 + ca * 6, y = p.y + ca * side * 12 + sa * 6;
  const a0 = Math.atan2(tgt.y - y, tgt.x - x), off = clamp(angDiff(a0, p.ang + side * 0.45), -0.7, 0.7), blast = { r: R.blast.r, dmg: R.blast.dmg }; // leaves the tubes, but never the wrong way
  const b = fireBullet(x, y, a0 + off, R.speed, 0, 0, 2.6, blast, '#ff8a3a'); if (!b) return null;
  b.pen = 4; b.impact = R.impact; b.ipen = R.ipen; b.pb = 0; b.src = 'your own Hornet missile';
  ARS.missiles.push({ b, blast, tgt, t: 0 }); G.shots++;
  for (let i = 0; i < 5; i++) { const q = part(x - ca * 14, y - sa * 14, -Math.cos(p.ang + rand(-0.5, 0.5)) * 90, -Math.sin(p.ang + rand(-0.5, 0.5)) * 90, 0.5, 5, 'rgba(200,200,200,.5)', 0.9, 12); q.kind = 3; }
  muzzleFx(x, y, a0 + off, false, null, 'c'); addLight(x, y, 150, '255,190,110', 0.08, 1.1); feelShake(2.5); feelKick(-ca, -sa, 3);
  AU.play('rlaunch', 0, x, y); return b;
}
function gpkRackTick(p, k, dt) { // the marks on what the next volley would take
  GPK.markT -= dt; if (GPK.markT > 0) return; GPK.markT = 0.15;
  if (k.charges > 0 && k.cd <= 0.2 && !gpkSeat(p) && !G.menu.open && !G.menu.ready) gpkRackPick(p, GPK.marks); else GPK.marks.length = 0;
}

/* ---------- Heron Wing ---------- */
function gpkFuelMax() { return GPK.hover.t + (gpkEng() ? GPK.hover.eng : 0); }
function gpkHover(p) { const k = p && p.pack; return k && k.on && k.id === 'hoverpack' ? k : null; }
/* heavies and flyers reach a hovering soldier, the small ones don't (bugHit, s25Reach) */
function gpkTall(a) {
  const p = G.player; if (!gpkHover(p)) return false;
  if (!(a.r >= 25 || a.d.hvy || a.big || a.alpha || a.colo || a.d.fly)) return false;
  return !G.world.h25 || h25At(p.x, p.y) + (p.z || 0) - h25At(a.x, a.y) < 60 + Math.max(0, a.r - 25);
}
function gpkHoverUse(p, k) {
  const H = GPK.hover; if (gpkSeat(p)) return;
  if (k.fuel == null) k.fuel = gpkFuelMax();
  if (k.fuel < H.min) { AU.play('err'); msg('Heron Wing: refuelling', '#ff9a3a'); return; }
  const g = G.world.h25 ? h25At(p.x, p.y) : 0;
  k.on = true; k.out = false; k.seen = G.time; k.z = G.world.h25 ? p.z || 0 : 0; k.az = g + k.z; k.g0 = g; k.dt = 0; p.diveT = p.proneT = 0; p.over25 = false; p.vz = 0; p.jz = null;
  AU.play('jump'); gpkDust(p, 10); addLight(p.x, p.y, 160, '110,220,255', 0.2, 1);
}
function gpkDust(p, n) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(50, 110), q = part(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8, Math.cos(a) * v, Math.sin(a) * v, 0.8, 7, 'rgba(160,150,140,.35)', 0.92, 14); q.kind = 3; } }
function gpkHoverTick(p, k, dt) {
  const H = GPK.hover, max = gpkFuelMax(); if (k.fuel == null) k.fuel = max;
  if (k.on && G.time - k.seen > 0.3) k.on = false; // it lay on the ground in the meantime
  k.seen = G.time;
  if (!k.on) { k.wait = Math.max(0, (k.wait || 0) - dt); if (k.wait <= 0) k.fuel = Math.min(max, k.fuel + dt * max / H.back); return; }
  p.jumpT = 0;
  if (p.ragT > 0 || p.diveT > 0 || p.proneT > 0 || gpkSeat(p)) { k.on = false; k.wait = H.wait; return; } // flung out of the air: 04k takes over from p.z
  p.z = 0; k.dt = dt; // gpkHoverMove puts the height back
  k.held = !!keys.KeyX && !k.out;
  if (k.held) {
    k.fuel -= dt; if (k.fuel <= 0) { k.fuel = 0; k.out = true; k.held = false; AU.play('empty'); }
    AU.loop('engine', 0.45, p.x, p.y); AU.tune('engine', 0.9);
    recordNoise(H.noise, p);
  }
  if (Math.random() < dt * 26) { const a = rand(0, TAU), v = rand(60, 120), q = part(p.x + Math.cos(a) * 10, p.y + Math.sin(a) * 10, Math.cos(a) * v, Math.sin(a) * v, 0.6, 5, 'rgba(160,150,140,.26)', 0.9, 12); q.kind = 3; }
}
/* what stops him in the air: tall rocks, gates, ground above him */
function gpkHoverRock(x, y, ox, oy, r) {
  for (const rk of rocksAt(x, y)) if (rk.gate || rk.r > GPK.hover.low) { const d = d2(x, y, rk.x, rk.y); if (d < (rk.r * 0.95 + r) ** 2 && d < d2(ox, oy, rk.x, rk.y)) return true; }
  return false;
}
/* one step of flight, instead of walking (first line of moveOnFoot, 12-controls). True = done */
function gpkHoverMove(p, dx, dy) {
  const k = gpkHover(p); if (!k) return false;
  const H = GPK.hover, w = G.world, h25 = w.h25, r = p.r, dt = k.dt, l = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(l / 6));
  if (h25) { // rises over a ledge in his way, sinks slowly where the ground falls away
    const ux = l > 0.01 ? dx / l : 0, uy = l > 0.01 ? dy / l : 0, g = h25At(p.x, p.y); let ahead = g;
    for (let s = 8; s <= 48 && l > 0.01; s += 8) ahead = Math.max(ahead, h25At(p.x + ux * s, p.y + uy * s));
    if (ahead - k.g0 > H.up) ahead = g; // too high for the wing: a wall
    const want = Math.max(g + H.z, ahead + 14);
    k.az += k.held ? clamp(want - k.az, -H.sink * dt, H.rise * dt) : -H.fall * dt;
  } else k.z = k.held ? Math.min(H.z, k.z + H.rise * dt) : k.z - H.fall * dt;
  const wall = (x, y, ox, oy) => gpkHoverRock(x, y, ox, oy, r) || (h25 && h25At(x, y) > k.az + (k.held ? 0 : 4));
  for (let i = 0; i < n; i++) {
    const x = p.x, y = p.y, nx = x + dx / n, ny = y + dy / n;
    if (!wall(nx, ny, x, y)) { p.x = nx; p.y = ny; } else if (!wall(nx, y, x, y)) p.x = nx; else if (!wall(x, ny, x, y)) p.y = ny; // slides along it
  }
  p.x = clamp(p.x, r - 380, w.W - r + 380); p.y = clamp(p.y, r - 380, w.H - r + 380); p.h25x = null; p.fpX = null;
  if (h25) { k.z = k.az - h25At(p.x, p.y); if (k.z < 0) { k.z = 0; k.az = h25At(p.x, p.y); } }
  if (!k.held) for (const rk of rocksAt(p.x, p.y)) { const ox = p.x - rk.x, oy = p.y - rk.y, d = Math.hypot(ox, oy) || 1, in_ = rk.r * 0.95 + r - d; if (in_ > 0) { const s = Math.min(in_, 190 * dt) / d; p.x += ox * s; p.y += oy * s; } } // coming down: drifts off the rock below
  if (k.z <= 0 && !k.held) { gpkHoverLand(p, k); return true; }
  if (h25) { p.z = k.z; p.jumpT = 0.5; p.jumpMax = 1; } // heights are real: drawn from p.z
  else { const h = Math.min(0.8, k.z / 60 + Math.sin(G.time * 4) * 0.02 * Math.min(1, k.z / 20)); p.jumpMax = 1; p.jumpT = 1 - Math.asin(Math.max(0.02, h)) / Math.PI; } // the jump arc of both views, held at this height
  return true;
}
function gpkHoverLand(p, k) {
  k.on = k.out = false; k.wait = GPK.hover.wait; k.z = 0; p.jumpT = 0; p.z = 0; p.fpX = null;
  if (G.world.h25) ground25(p); else pushOut(p, p.r, 380);
  gpkDust(p, 8); AU.play('jumpland');
}
/* C or Ctrl in the air: cuts the wing and dives down. V needs the ground */
gearOn('key', code => {
  const p = G.player, k = gpkHover(p); if (!k || p.dead) return false;
  if (code === 'KeyV') { AU.play('err'); msg('Land to use melee'); return true; }
  if (code !== 'KeyC' && code !== 'ControlLeft' && code !== 'ControlRight') return false;
  if (p.stam < 0.25) return true;
  k.on = k.out = false; k.wait = GPK.hover.wait; p.jumpT = 0;
  if (G.world.h25) { p.vz = 0; p.top25 = k.az; p.h25x = p.x; p.h25y = p.y; p.over25 = p.z > 0; } // 04m: a dive off a ledge
  startDive(); return true;
});
gearOn('speed', p => { if (!gpkHover(p)) return 1; let m = GPK.hover.speed * (p.sprint ? 1 / 1.55 : 1); if (G.hz && G.hz.quake > 0 && !hasBooster('surefoot')) m /= 0.55; return m; });
gearOn('spread', p => gpkHover(p) ? GPK.hover.spread : 1);
gearOn('reset', () => { GPK.marks.length = 0; });

/* ---------- drawing: top-down packs in the soldier's own frame (facing +x, his back at -x) ---------- */
function gpkPlate(x, y, w, h, r, col, lit) { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.fillStyle = lit || 'rgba(215,225,240,.16)'; ctx.fillRect(x + 0.8, y + 0.6, w - 1.6, 1); ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.fillRect(x + 0.8, y + h - 1.6, w - 1.6, 1); }
function gpkDrawCloak(p) {
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-15.5 - i * 2.4, s * (7.5 + i * 1.2)); ctx.rotate(s * (0.35 + i * 0.16)); ctx.fillStyle = i & 1 ? '#4d4a60' : '#33323f'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(200,190,255,.2)'; ctx.fillRect(-4, -1.6 * s - 0.4, 7, 0.8); ctx.fillStyle = 'rgba(150,110,255,.75)'; ctx.fillRect(-3, -0.3, 5, 0.6); ctx.restore(); }
  gpkPlate(-19, -6, 12, 12, 2, '#33323f'); gpkPlate(-17, -3, 7, 6, 1, '#16161e');
  const k = p && p.pack, f = k && k.left != null ? k.left / gpkCloakMax() : 1; ctx.fillStyle = 'rgba(160,125,255,' + (0.35 + 0.6 * f) + ')'; ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-13.5, -2.4); ctx.lineTo(-10, 0); ctx.lineTo(-13.5, 2.4); ctx.closePath(); ctx.fill();
}
function gpkDrawRack(p) {
  const n = p && p.pack ? p.pack.charges * 2 : 8; gpkPlate(-19, -6, 11, 12, 1.5, '#3c4530'); ctx.fillStyle = '#6f4230'; ctx.fillRect(-17.5, -3.4, 6, 6.8); ctx.fillStyle = '#2a2d31'; ctx.fillRect(-13, -13, 3, 26);
  for (const s of [-1, 1]) { const y = s * 12.5; gpkPlate(-17, y - 5, 17, 10, 1.2, '#5a6644'); ctx.fillStyle = '#23262a'; ctx.fillRect(-15.5, y - 5.2, 1.8, 10.4); ctx.fillRect(-4, y - 5.2, 1.8, 10.4); ctx.fillStyle = '#6f4230'; ctx.fillRect(-12, y - 2.8, 6.5, 5.6);
    for (const o of [-1, 1]) { ctx.fillStyle = '#14171a'; ctx.beginPath(); ctx.arc(0.4, y + o * 2.3, 1.9, 0, TAU); ctx.fill(); const i = (s > 0 ? 2 : 0) + (o > 0 ? 1 : 0); if (n > i || n > i + 4) { ctx.fillStyle = '#d9562a'; ctx.beginPath(); ctx.arc(0.8, y + o * 2.3, 1.2, 0, TAU); ctx.fill(); } } }
}
function gpkDrawWing(p, jh) {
  const up = jh > 0 ? 1 : 0;
  if (up) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) for (const [R, a] of [[11 + Math.random() * 2.5, 0.5], [5, 0.9]]) { const g = ctx.createRadialGradient(-16, s * 10.5, 0, -16, s * 10.5, R); g.addColorStop(0, 'rgba(200,250,255,' + a + ')'); g.addColorStop(0.4, 'rgba(70,200,255,' + a * 0.6 + ')'); g.addColorStop(1, 'rgba(30,120,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(-16, s * 10.5, R, 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = go; }
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-13, s * 7); ctx.rotate(s * (0.12 + i * 0.3 + (up ? -0.05 : 0.35))); ctx.fillStyle = i & 1 ? '#7f898d' : '#aeb4b4'; ctx.beginPath(); ctx.moveTo(-1.5, 0); ctx.lineTo(2.4, 0); ctx.lineTo(0.4, s * (17 - i * 2.6)); ctx.lineTo(-2.2, s * (14.5 - i * 2.6)); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(20,26,30,.45)'; ctx.fillRect(-1.6, 0, 0.7, s * (13 - i * 2.4)); ctx.restore(); }
    ctx.strokeStyle = '#c4cacb'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-16, s * 10.5, 3.6, 0, TAU); ctx.stroke(); ctx.fillStyle = up ? '#c8f8ff' : '#1c4a5c'; ctx.beginPath(); ctx.arc(-16, s * 10.5, 2.2, 0, TAU); ctx.fill(); }
  gpkPlate(-18.5, -4, 11, 8, 2, '#8d979b'); ctx.fillStyle = '#56dcff'; ctx.fillRect(-17, -0.5, 7, 1); ctx.fillStyle = '#f2c230'; ctx.fillRect(-9.4, -2, 1.2, 4);
}
/* on the ground: the same pack, bigger, over a soft shadow */
function gpkDrop(pod) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(pod.x + 4, pod.y + 5, 19, 14, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(pod.x, pod.y); ctx.rotate(-Math.PI / 2); ctx.scale(1.15, 1.15); ctx.translate(12, 0); pod.pack.def.draw({ pack: pod.pack }, 0); ctx.restore(); return true;
}
/* screen space: a small gauge under him while it matters, and marks on the next volley's targets */
function gpkGauge(p, f, col, warn) {
  const x = w2sx(p.x), y = w2sy(p.y, G.world.h25 ? groundZ(p.x, p.y) + (p.z || 0) : v25Z(p)) + (V25.on ? 30 : 38) * SCALE, W = 46;
  ctx.fillStyle = 'rgba(8,10,14,.72)'; ctx.fillRect(x - W / 2 - 1, y - 1, W + 2, 6); ctx.fillStyle = warn && Math.sin(G.t * 22) > 0 ? '#ff6b4a' : col; ctx.fillRect(x - W / 2, y, W * clamp(f, 0, 1), 4);
}
gearOn('screen', p => {
  const k = p.pack; if (!k || p.dead || p.dropT > 0) return;
  if (k.id === 'cloakpack' && k.on) gpkGauge(p, k.left / gpkCloakMax(), '#a88cff', k.left < 1.5);
  else if (k.id === 'hoverpack' && k.on) gpkGauge(p, k.fuel / gpkFuelMax(), '#56dcff', k.fuel < 1);
  else if (k.id === 'rackpack') for (const a of GPK.marks) { if (a.hp <= 0 || k.cd > 0.2) continue;
    const x = w2sx(a.x), y = w2sy(a.y, v25Z(a) + (V25.on ? a.r * 0.8 : 0)), s = Math.max(9, (a.r + 5) * SCALE), q = 4 + s * 0.22; ctx.lineWidth = 3.5;
    for (const c of ['rgba(0,0,0,.55)', '#ff9a4a']) { ctx.strokeStyle = c; ctx.beginPath(); for (const u of [-1, 1]) { ctx.moveTo(x + u * s, y - q); ctx.lineTo(x + u * (s + q * 0.8), y); ctx.lineTo(x + u * s, y + q); } ctx.stroke(); ctx.lineWidth = 1.6; } }
});
gearOn('lights', (L, E) => {
  const p = G.player, k = gpkHover(p); if (!k || p.dead) return;
  L(p.x, p.y, 130, '90,210,255', 0.5); if (!V25.on) E(p.x - Math.cos(p.ang) * 20, p.y - k.z * 0.55 - Math.sin(p.ang) * 20, 16, '90,215,255', 0.5);
});
