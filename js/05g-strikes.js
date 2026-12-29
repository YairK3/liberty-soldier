'use strict';
/* Gear pack: strikes (rules and drawing). See docs/gear-kit.md. Menus and icons: 13-strikes.js.
   singular  Orbital Undertow   a gravity well drags enemies into a clump for 4 s, then collapses in a strong small blast. Heavies come slowly, titans
                                and bosses not at all; the soldier only feels it inside the core (= the blast, the red circle)
   burrower  Falcon Deepkey     a bomb that dives in and bursts from below a second later: huge in a small circle, armour 5, and every opening of the
                                nest it lands in is sealed one after the other
   gunship   Falcon Lookout     Falcon-1 stays and circles for 14 s; its door cannon picks off the most dangerous enemy in the area, never one near you
   mirror    Orbital Sweepline  a beam that follows your cursor for 7 s at limited speed and leaves burning ground; your guns are locked while you steer
   State in GS, cleared by the reset hook. GSN holds the numbers; radii grow with the Targeting Computer (tgtMul), damage ×1.25 at tier 3. */
const GSN = {
  well: { R: 260, core: 115, T: 4, pull: 185, heavy: 60, you: 95, dmg: 850 },
  key: { r: 80, dmg: 2400, wait: 1, nest: 45 },
  ship: { R: 340, orbit: 235, turn: 0.95, T: 14, come: 1.5, rate: 0.62, dmg: 230, pen: 4, safe: 120, fly: 0.2 },
  beam: { r: 34, T: 7, speed: 215, dps: 700, you: 95, gap: 38, reach: 760 },
};
const GS = { wells: [], keys: [], seal: [], ships: [], shells: [], beams: [] };
gearOn('reset', () => { for (const k in GS) GS[k].length = 0; });
GEAR.sets.push('g-strikes');
GEAR.sheets.push(() => (SAVE.loadout || []).includes('gunship') ? ['gs-lookout'] : null);

gearCallins([
  { id: 'singular', name: 'Orbital Undertow', code: 'RDLRU', cd: 115, delay: 1, kind: 'singular', icon: 'singular', cat: 'strike', tint: '#ff5a3c', trigger: gsWell, shape: k => ({ r: GSN.well.core * k }), first: 0,
    desc: 'A gravity well drags enemies into a clump for 4 s, then collapses in a blast. Stay out of the core.' },
  { id: 'mirror', name: 'Orbital Sweepline', code: 'RUUDL', cd: 100, delay: 0.8, kind: 'mirror', icon: 'mirror', cat: 'strike', tint: '#ff5a3c', trigger: gsBeam, shape: k => ({ r: GSN.beam.r * k }), first: 0,
    desc: 'You steer the beam with your cursor for 7 s. It burns whatever it crosses, you included. Your guns are locked meanwhile.' },
  { id: 'burrower', name: 'Falcon Deepkey', code: 'URLUR', cd: 60, rearm: 100, delay: 0.5, kind: 'burrower', icon: 'burrower', cat: 'strike', falcon: 1, tint: '#ff5a3c', trigger: gsKey, shape: k => ({ r: GSN.key.r * k }), first: () => jetT(0) + 0.06 + GSN.key.wait,
    desc: 'A bomb that digs in and bursts from below. Breaks heavy armour and seals the whole nest it lands in.' },
  { id: 'gunship', name: 'Falcon Lookout', code: 'ULRUR', cd: 60, rearm: 140, delay: 0.6, kind: 'gunship', icon: 'gunship', cat: 'strike', falcon: 1, safe: true, tint: '#ff5a3c', trigger: gsShip, shape: k => ({ r: GSN.ship.R * k }), first: GSN.ship.come,
    desc: 'Falcon-1 circles for 14 s and picks off the most dangerous enemies. It never fires close to you.' },
], { singular: { c: 14, r: 3 }, mirror: { c: 12, r: 2 }, burrower: { c: 12, r: 2 }, gunship: { c: 14, r: 2 } });

/* ---------- shared rules ---------- */
function gsDmg() { return moduleLvl('targeting') >= 3 ? 1.25 : 1; }
function gsAlive() { const p = G.player; return !p.dead && p.dropT <= 0; }
/* a blast that counts once per colossus (its parts share one pool of health); pen overrides the size rule of explode() */
function gsBlast(x, y, r, dmg, src, pen) {
  const near = new Map(), hid = [];
  for (const a of G.aliens) if (a.colo && a.hp > 0) { const d = Math.hypot(a.x - x, a.y - y) - a.r, o = near.get(a.colo); if (d > r) continue; if (!o) near.set(a.colo, { a, d }); else if (d < o.d) { hid.push([o.a, o.a.hp]); o.a.hp = 0; o.a = a; o.d = d; } else { hid.push([a, a.hp]); a.hp = 0; } }
  G.blastSrc = src; G.blastPen = pen || 0; fx2Kind('b'); explode(x, y, r, dmg, true); G.blastSrc = null; G.blastPen = 0;
  for (const [a, hp] of hid) if (a.colo.hp > 0) a.hp = hp;
}

/* ---------- Undertow ---------- */
function gsWell(b) {
  const N = GSN.well; GS.wells.push({ x: b.x, y: b.y, t: 0, k: tgtMul(), ph: Math.random() * TAU });
  G.zones.push({ c: b.c, x: b.x, y: b.y, ang: b.ang, life: N.T + 0.1, max: N.T + 0.1 });
  msg('Undertow open. Stay out of the core!', '#ff8a6a'); AU.play('laserup', 0, b.x, b.y); AU.play('rumble', 0, b.x, b.y);
}
/* how fast the well drags an enemy (0 = not at all) */
function gsPullSpeed(a) {
  if (a.hp <= 0 || a.emerge > 0 || a.under || a.colo || a.big || a.alpha || a.type === 'titan' || a.tut || a.rangeDummy || a.air) return 0;
  return arsBig(a) ? GSN.well.heavy : GSN.well.pull;
}
const GS_L = [];
function gsWellStep(q, dt) {
  const N = GSN.well, R = N.R * q.k, f = Math.min(1, q.t / 0.5), p = G.player;
  q.t += dt; GS_L.length = 0; queryAliens(q.x, q.y, R + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (d2(a.x, a.y, q.x, q.y) < (R + a.r) ** 2) GS_L.push(a); }
  for (const a of GS_L) {
    const v = gsPullSpeed(a); if (!v) continue;
    const dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy) || 1, s = v * f * (1.15 - 0.45 * Math.min(1, d / R)) * dt; // stronger further in
    a.aggro = true; a.slow = Math.max(a.slow || 0, 0.12); if (v === N.pull && a.state && !a.d.mach && !a.d.coda) { a.state = 0; a.stT = Math.max(a.stT || 0, 0.8); } // a leap or dive doesn't escape it
    if (d < 14) continue;
    const m = Math.min(s, d - 10), sw = d > 45 ? 0.45 : 0; a.x += (dx - dy * sw) / d * m; a.y += (dy + dx * sw) / d * m;
    if (!a.d.fly) pushOut(a, a.r);
  }
  if (gsAlive() && !p.mech && !p.car && !p.emp) { const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), c = N.core * q.k; if (d < c && d > 8) { const m = N.you * f * dt; p.x += dx / d * m; p.y += dy / d * m; pushOut(p, p.r, 380); } }
  AU.loop('chargehum', 0.9, q.x, q.y); G.shake = Math.max(G.shake, 1.2 + q.t * 0.5);
  gsWellFx(q, dt, R);
  if (q.t < N.T) return true;
  AU.play('lance', 0, q.x, q.y); gsBlast(q.x, q.y, N.core * q.k, N.dmg * gsDmg(), 'your orbital undertow', 5);
  if (g25On()) G.booms.push({ x: q.x, y: q.y, r: 190 * q.k, t: 0, max: 0.5, color: '190,170,255' }); return false;
}
function gsWellFx(q, dt, R) { // dust, stones and light drawn in along a spiral
  const T = q.t / GSN.well.T, n = dt * (45 + 60 * T), c = g25On();
  for (let i = Math.floor(n + Math.random()); i-- > 0;) {
    const a = Math.random() * TAU, d = R * (0.35 + 0.65 * Math.sqrt(Math.random())), x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d, life = rand(0.45, 0.8), v = d / life, vx = -Math.cos(a - 0.45) * v, vy = -Math.sin(a - 0.45) * v, k = i % 3;
    if (c) {
      if (k === 0) { const s = fx25Dust(x, y, 7, 16, life, 0.5); s.vx = vx; s.vy = vy; s.vh = 40; s.drag = 0; s.wind = 0; }
      else if (k === 1) { const s = fx25P(FX25_ROCK, x, y, 2, vx * 0.8, vy * 0.8, rand(40, 90), life, 1, 1), E = fx25Earth(); s.s0 = s.s1 = rand(1.4, 3.6); s.spin = rand(-9, 9); s.hot = 0; s.r = E[0] * 0.6; s.g = E[1] * 0.58; s.b = E[2] * 0.58; }
      else { const s = fx25P(FX25_STREAK, x, y, 4, vx, vy, rand(30, 60), life, rand(1, 1.8), 0.4); s.r = 190; s.g = 180; s.b = 255; s.str = 0.09; s.fin = 0.15; s.fout = 0.7; }
    } else { const s = part(x, y, vx, vy, life, k ? 2 : 9, k === 2 ? '#c8baff' : k ? '#6a5a4c' : 'rgba(150,132,112,.35)', 1, k ? 0 : 8); if (!k) s.kind = 3; }
  }
}

/* ---------- Deepkey ---------- */
function gsKey(b) {
  const N = GSN.key, ja = b.ang + Math.PI / 2, t = jetT(0) + 0.06;
  G.jets.push({ x: b.x, y: b.y, ang: ja, t: 0, max: 0.9 });
  G.strikes.push({ x: b.x, y: b.y, r: 26, dmg: 150, t, warn: false, src: 'your own Deepkey' }); // the casing punching in
  GS.keys.push({ x: b.x, y: b.y, t: -t, k: tgtMul(), rot: Math.random() * TAU });
  G.zones.push({ c: b.c, x: b.x, y: b.y, ang: b.ang, life: t + N.wait + 0.1, max: t + N.wait + 0.1 });
  AU.play('jet', Math.cos(ja) >= 0 ? 1 : -1, b.x, b.y); AU.play('heavy', 0, b.x, b.y);
}
/* the living nest a point lies in: near its middle or any of its openings, or null */
function gsNestAt(x, y, r) { for (const n of G.world.nests) if (!n.dead && (d2(x, y, n.x, n.y) < (n.r + r) ** 2 || n.holes.some(h => d2(x, y, h.x, h.y) < (h.r + r) ** 2))) return n; return null; }
function gsKeyStep(q, dt) {
  const N = GSN.key, was = q.t; q.t += dt;
  if (q.t < 0) return true;
  if (was < 0) { AU.play('rumble', 0, q.x, q.y); AU.play('chargewarn', 0, q.x, q.y); }
  G.shake = Math.max(G.shake, 2 + 5 * q.t / N.wait);
  if (Math.random() < dt * 40) { const a = Math.random() * TAU, d = rand(4, N.r * q.k * q.t / N.wait), x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d;
    if (g25On()) { const s = fx25Dust(x, y, 4, 15, 0.7, 0.55); s.vh = rand(40, 90); } else { const s = part(x, y, rand(-12, 12), rand(-40, -15), 0.6, 5, 'rgba(120,100,80,.4)', 0.94, 14); s.kind = 3; } }
  if (q.t < N.wait) return true;
  const r = N.r * q.k, n = gsNestAt(q.x, q.y, N.nest);
  gsBlast(q.x, q.y, r, N.dmg * gsDmg(), 'your own Deepkey', 5);
  gsGeyser(q.x, q.y, r);
  if (n && !n.dead) { const L = n.holes.filter(h => !h.dead).sort((a, b) => d2(a.x, a.y, q.x, q.y) - d2(b.x, b.y, q.x, q.y)); L.forEach((h, i) => GS.seal.push({ n, h, t: 0.12 + i * 0.13 })); }
  return false;
}
function gsGeyser(x, y, r) { // earth thrown straight up, more than an ordinary shell
  if (g25On()) { const E = fx25Earth(); for (let i = 0; i < 26; i++) { const a = i * 2.4, l = rand(0.03, 0.2), V = rand(430, 820), s = fx25P(FX25_DIRT, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, 3, Math.cos(a) * V * l, Math.sin(a) * V * l, V, rand(1.4, 2.1), r * 0.13, r * 0.3), d = rand(0.4, 0.65); s.grav = 800; s.str = 0.17; s.r = E[0] * d; s.g = E[1] * d; s.b = E[2] * d; s.fout = 0.45; s.len = r * 0.5; s.drag = 0.25; } return; }
  const pal = G.world.pal; for (let i = 0; i < 30; i++) { const q = part(x + rand(-14, 14), y + rand(-14, 14), rand(-70, 70), rand(-70, 70), rand(1.1, 1.8), rand(2.5, 5.5), i % 5 ? pal.pebble : '#ff9a4a', 0.98); q.kind = 1; q.h = 3; q.vh = rand(380, 720); }
}

/* ---------- Lookout ---------- */
function gsShip(b) {
  GS.ships.push({ x: b.x, y: b.y, t: 0, k: tgtMul(), a0: b.ang + Math.PI, fireT: GSN.ship.come, px: 0, py: 0, h: 0, shots: 0 });
  msg('Lookout on station', '#ff8a6a'); AU.play('jet', 1, b.x, b.y);
}
/* where the aircraft is t seconds in, and its heading; it swings in from outside, circles clockwise and swings out again */
const GS_P = { x: 0, y: 0, h: 0 };
function gsShipAt(q, t, o) {
  const N = GSN.ship, at = u => { const a = q.a0 + u * N.turn, i = 1 - clamp(u / N.come, 0, 1), e = Math.max(0, u - N.come - N.T), r = N.orbit + 1150 * i * i + 520 * e * e; return [q.x + Math.cos(a) * r, q.y + Math.sin(a) * r]; };
  const A = at(t), B = at(t + 0.03); o = o || GS_P; o.x = A[0]; o.y = A[1]; o.h = Math.atan2(B[1] - A[1], B[0] - A[0]); return o;
}
function gsShipScore(a, p, alive) { // what the gunner wants most: callers, then heavies by size, then whatever is after you
  let s = Math.min(a.max, 1500) + (a.colo ? 2500 : a.big || a.type === 'titan' ? 1800 : arsBig(a) ? 1200 : 0) + (a.calling > 0 ? 6000 : 0) + (a.aggro ? 400 : 0);
  if (alive) s += Math.max(0, 500 - Math.hypot(a.x - p.x, a.y - p.y)); return s;
}
function gsShipPick(q) {
  const N = GSN.ship, R = N.R * q.k, p = G.player, alive = gsAlive(); let best = null, bs = -1;
  queryAliens(q.x, q.y, R + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under || a.tut || a.air || (a.gsT || 0) > G.t || d2(a.x, a.y, q.x, q.y) > R * R) continue;
    if (alive && d2(a.x, a.y, p.x, p.y) < (N.safe + a.r) ** 2) continue;
    const s = gsShipScore(a, p, alive); if (s > bs) { bs = s; best = a; } }
  return best;
}
/* the cannon's muzzle in the world: ground point under it and height above the ground */
function gsGun(P) { const m = PL25.meta['gs-lookout'] && PL25.meta['gs-lookout'].gun || [25, 37, -2], K = V25.on ? 1.35 : 1, c = Math.cos(P.h), s = Math.sin(P.h); return { x: P.x + (m[0] * c - m[1] * s) * K, y: P.y + (m[0] * s + m[1] * c) * K, z: V25.on ? POD25.JET + m[2] * K : 0 }; }
function gsShipStep(q, dt) {
  const N = GSN.ship; q.t += dt; q.fireT -= dt;
  if (!q.out && q.t > N.come + N.T) { q.out = true; msg('Lookout leaving', '#9fb6c8'); AU.play('jet', -1, q.x, q.y); }
  if (q.t > N.come + N.T + 2.2) return false;
  if (q.out || q.fireT > 0) return true;
  const a = gsShipPick(q); if (!a) { q.fireT = 0.15; return true; }
  const m = gsGun(gsShipAt(q, q.t)), dmg = N.dmg * gsDmg(), ang = Math.atan2(a.y - m.y, a.x - m.x); q.fireT = N.rate; q.shots++; q.flash = 0.07;
  if (a.hp <= dmg * 0.5) a.gsT = G.t + N.fly + 0.05; // this round will do: don't spend the next one on it as well
  GS.shells.push({ a, x0: m.x, y0: m.y, z0: m.z, x: a.x, y: a.y, t: 0, dmg });
  if (g25On()) fx25Muzzle(m.x, m.y, m.z, ang, true, '#ffcf8a', 'c'); else if (!V25.on) muzzleFx(m.x, m.y, ang, true, null, 'c');
  addLight(m.x, m.y, 130, '255,200,120', 0.06, 0.6); AU.play('acannon', 0, q.x, q.y); return true;
}
function gsShellStep(s, dt) {
  const N = GSN.ship, a = s.a; s.t += dt; if (a.hp > 0) { s.x = a.x; s.y = a.y; } if (s.t < N.fly) return true;
  const p = G.player; if (gsAlive() && d2(s.x, s.y, p.x, p.y) < 70 * 70) return false; // it ran at you while the round was in the air: a dud, not a hit on you
  G.ally = true;
  if (a.hp > 0 && !a.under) damageAlien(a, s.dmg, (s.x - s.x0) * 2, (s.y - s.y0) * 2, false, N.pen);
  explode(s.x, s.y, 30, 45, false, true); G.ally = false; return false;
}

/* ---------- Sweepline ---------- */
function gsBeam(b) {
  GS.beams.length = 0; GS.beams.push({ x: b.x, y: b.y, t: 0, k: tgtMul(), lx: b.x, ly: b.y, tick: 0 });
  msg('Sweepline live: steer it with your cursor', '#ff8a6a'); AU.play('laserup', 0, b.x, b.y);
}
function gsCursor() { const m = V25.on ? s2wGround(mouse.sx, mouse.sy, 0) : screenToWorld(mouse.sx, mouse.sy); return m; }
function gsBeamStep(q, dt) {
  const N = GSN.beam, p = G.player, w = G.world, r = N.r * q.k, dps = N.dps * gsDmg(); q.t += dt;
  if (!gsAlive() || q.t > N.T) { AU.play('done'); return false; }
  if (!CM.ready && !CM.open) mouse.consumed = true; // both hands on the controls: no shooting (a beacon can still be thrown)
  const m = gsCursor(); let tx = m.x, ty = m.y; const far = Math.hypot(tx - p.x, ty - p.y); if (far > N.reach) { tx = p.x + (tx - p.x) / far * N.reach; ty = p.y + (ty - p.y) / far * N.reach; }
  tx = clamp(tx, 10, w.W - 10); ty = clamp(ty, 10, w.H - 10);
  const dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, N.speed * dt); q.x += dx / d * s; q.y += dy / d * s; q.tx = tx; q.ty = ty;
  GS_L.length = 0; queryAliens(q.x, q.y, r + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.emerge <= 0 && !a.under && d2(a.x, a.y, q.x, q.y) < (r + a.r) ** 2 && !(a.colo && GS_L.some(o => o.colo === a.colo))) GS_L.push(a); } // a colossus burns once, not once per part
  for (const a of GS_L) { damageAlien(a, dps * dt, 0, 0, true); if (a.hp > 0 && !a.colo) a.burn = Math.max(a.burn || 0, 1); }
  for (const n of w.nests) if (!n.dead) for (const h of n.holes) if (!h.dead && d2(q.x, q.y, h.x, h.y) < (r + h.r) ** 2) damageHole(n, h, dps * 0.55 * dt, true);
  if ((q.tick -= dt) <= 0) { q.tick += 0.25; const D = dps * 0.2; // things that only know blasts get four small ones a second
    damageEggs(q.x, q.y, r, D, true); if (w.evac) m2Blast(q.x, q.y, r, D); if (w.outposts) outBlast(q.x, q.y, r, D); if (w.roost) roostBlast(q.x, q.y, r, D);
    const tw = w.tower; if (tw && !tw.dead && d2(q.x, q.y, tw.x, tw.y) < (r + tw.r) ** 2) damageTower(D); }
  if (d2(q.x, q.y, p.x, p.y) < (r + p.r) ** 2) { G.hitBy = 'your own sweepline'; G.stat.fire = 0.5; hurtPlayer(N.you * dt, true); G.hitBy = null; }
  if (d2(q.x, q.y, q.lx, q.ly) > N.gap * N.gap) { q.lx = q.x; q.ly = q.y; G.fires.push({ x: q.x, y: q.y, r: 24 * q.k, life: 2.6, max: 2.6, src: 'your own sweepline', plain: true }); decal(q.x, q.y, 30, 'rgba(20,10,5,.4)', 2); }
  if (!g25On()) for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, v = rand(70, 190); part(q.x, q.y, Math.cos(a) * v, Math.sin(a) * v, 0.35, 2.6, Math.random() < 0.5 ? '#fff6d8' : '#ffc45a', 0.9); }
  G.shake = Math.max(G.shake, 1.6); AU.loop('laser', Math.min(1, (N.T - q.t) * 2), q.x, q.y); return true;
}

function gsRun(L, f, dt) { for (let i = L.length - 1; i >= 0; i--) if (!f(L[i], dt)) L.splice(i, 1); }
gearOn('tick', dt => {
  gsRun(GS.wells, gsWellStep, dt); gsRun(GS.keys, gsKeyStep, dt); gsRun(GS.ships, gsShipStep, dt); gsRun(GS.shells, gsShellStep, dt); gsRun(GS.beams, gsBeamStep, dt);
  gsRun(GS.seal, (s, dt) => (s.t -= dt) > 0 || (killHole(s.n, s.h), gsGeyser(s.h.x, s.h.y, 40), false), dt);
});

/* ---------- drawing ---------- */
function gsRing(x, y, r, rgb, a, dash) { ctx.save(); ctx.strokeStyle = 'rgba(' + rgb + ',' + a + ')'; ctx.lineWidth = 2 / Math.max(0.6, G.zoom || 1); if (dash) ctx.setLineDash([12, 10]); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.restore(); }
function gsWellGround(q) {
  const N = GSN.well, R = N.R * q.k, f = Math.min(1, q.t / 0.5), T = q.t / N.T, sp = q.t * (2 + 2.2 * T) + q.ph; gsRing(q.x, q.y, R, '190,175,255', 0.3 * f, true);
  const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R * 0.75); g.addColorStop(0, 'rgba(4,3,12,' + 0.92 * f + ')'); g.addColorStop(0.3, 'rgba(12,8,30,' + 0.62 * f + ')'); g.addColorStop(1, 'rgba(20,14,44,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R * 0.75, 0, TAU); ctx.fill();
  gsRing(q.x, q.y, N.core * q.k, '255,86,60', (0.35 + 0.5 * T) * f); // the blast's edge, brighter as it nears
  const go = ctx.globalCompositeOperation; ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) { // arms that wind into the core: a dark furrow, then a lit thread beside it
    const c = pass ? '178,156,255' : '14,8,34', A = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R); A.addColorStop(0, `rgba(${c},${(pass ? 0.75 : 0.5) * f})`); A.addColorStop(0.45, `rgba(${c},${(pass ? 0.34 : 0.22) * f})`); A.addColorStop(1, `rgba(${c},0)`);
    ctx.strokeStyle = A; if (pass) ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { ctx.lineWidth = pass ? 2.2 + (i & 1) : 7; ctx.beginPath(); for (let j = 0; j <= 26; j++) { const u = j / 26, r = R * (1 - u) ** 1.25 + 6, a = sp + i / 6 * TAU + u * 3.4 + pass * 0.07, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r; if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); } }
  ctx.restore(); ctx.globalCompositeOperation = go;
}
function gsWellBall(q) { // the well itself: a black ball in a burning ring, floating over the middle
  const T = q.t / GSN.well.T, f = Math.min(1, q.t / 0.35), end = clamp((T - 0.9) * 10, 0, 1), r = (15 + 9 * T) * f * (1 - 0.75 * end) + Math.sin(q.t * 40) * T, tilt = V25.on ? 0.36 : 0.5;
  ctx.save(); v25Up(ctx, q.x, q.y, groundZ(q.x, q.y) + 40); if (!V25.on) ctx.translate(0, -8); const A = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 4.4), ring = (a0, a1) => { for (const [w, c, k] of [[r * 0.95, 'rgba(120,90,255,.4)', 2], [r * 0.5, 'rgba(255,170,120,.75)', 1.75], [r * 0.2, 'rgba(255,250,240,1)', 1.55]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(0, 0, r * k, r * k * tilt, -0.25, a0, a1); ctx.stroke(); } };
  A.addColorStop(0, 'rgba(190,165,255,.7)'); A.addColorStop(0.3, 'rgba(110,80,240,.28)'); A.addColorStop(1, 'rgba(60,40,200,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = A; ctx.beginPath(); ctx.arc(0, 0, r * 4.4, 0, TAU); ctx.fill(); ring(Math.PI, TAU);
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#020106'; ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(235,225,255,.95)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.globalCompositeOperation = 'lighter'; ring(0, Math.PI); ctx.restore();
}
function gsKeyGround(q) { // the hole it left, and cracks that run out to the edge of the blast while it works its way down
  if (q.t < 0) return; const f = Math.min(1, q.t / GSN.key.wait), R = GSN.key.r * q.k, go = ctx.globalCompositeOperation; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) { if (pass) ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) { let a = i / 8 * TAU, x = Math.cos(a) * 9, y = Math.sin(a) * 9; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 1; j < 6; j++) { const d = 9 + (R - 12) * f * j / 5, b = a + 0.22 * Math.sin(i * 5.1 + j * 2.7); ctx.lineTo(Math.cos(b) * d, Math.sin(b) * d); }
      ctx.strokeStyle = pass ? 'rgba(255,' + (90 + 110 * f | 0) + ',50,' + (0.35 + 0.65 * f) + ')' : 'rgba(10,6,4,.8)'; ctx.lineWidth = pass ? 1.4 + 2.2 * f : 6; ctx.stroke(); } }
  ctx.globalCompositeOperation = go; ctx.fillStyle = '#0a0705'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,150,70,' + (0.4 + 0.6 * f) + ')'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
}
/* the aircraft in 2.5D: the baked cell nearest its heading, turned by the small rest so it banks round smoothly */
function gsPlane25(q) {
  const P = gsShipAt(q, q.t), i = pl25Yaw(P.h, 32), a = i / 32 * TAU, sa = h => Math.atan2(Math.sin(h) * V25.KY, Math.cos(h)), M = PL25.meta['gs-lookout'], z = POD25.JET, K = 1.35, p = G.player; pl25Begin(P.x, P.y, z);
  if (PL25.shade) { PL25.a = 0.6; pl25Cell('gs-lookout', i, 0, 0, 0, null, K); pl25End(); return; }
  const gy = groundZ(P.x, P.y), ox = P.x - p.x, oy = (P.y - p.y) * V25.KY - (z + gy - groundZ(p.x, p.y)) * V25.KZ, want = gsAlive() && Math.hypot(ox, oy) < 62 ? 0.65 : 1; PL25.a = q.fa = (q.fa === undefined ? 1 : q.fa) + (want - (q.fa === undefined ? 1 : q.fa)) * 0.12; // never hide the soldier
  ctx.translate(0, -z * V25.KZ); ctx.rotate(sol2AngD(sa(P.h), sa(a))); ctx.translate(0, z * V25.KZ);
  const flame = () => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = PL25.a; for (const m of M.jet) { const o = pl25At(a, m, K), oX = o.x, oY = o.wy * V25.KY - (z + m[2] * K) * V25.KZ, l = 26 + Math.random() * 9, ux = -Math.cos(a), uy = -Math.sin(a) * V25.KY, n = Math.hypot(ux, uy) || 1, nx = -uy / n * 3, ny = ux / n * 3, g = ctx.createLinearGradient(oX, oY, oX + ux * l, oY + uy * l);
    g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(0.3, 'rgba(255,150,60,.6)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(oX + nx, oY + ny); ctx.lineTo(oX + ux * l, oY + uy * l); ctx.lineTo(oX - nx, oY - ny); ctx.closePath(); ctx.fill(); } ctx.restore(); };
  const away = Math.sin(a) > 0; if (away) flame(); pl25Cell('gs-lookout', i, 0, 0, 0, null, K); if (!away) flame();
  if (Math.sin(G.t * 7) > 0.2) M.lamp.forEach((m, j) => { const o = pl25At(a, m, K), r = 8, y = o.wy * V25.KY - (z + m[2] * K) * V25.KZ; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(lightSprite(j ? '106,255,138' : '255,74,58'), o.x - r, y - r, r * 2, r * 2); ctx.restore(); });
  pl25End();
}
const GS_FLAT = () => !(V25.on && pl25Ok('gs-lookout'));
function gsPlaneFlat(q) { // seen from straight above: the painted strike jet squeezed by its bank, with tanks and the door cannon
  const P = gsShipAt(q, q.t), k = 0.86, up = V25.on ? POD25.JET : 0, y = P.y + v25Lift(up); if (!inView(P.x, y, 420)) return;
  const local = f => { ctx.save(); ctx.rotate(P.h); ctx.scale(1, k); f(); ctx.restore(); }, body = shadow => { const ok = typeof pvOk === 'function' && pvOk('v-jet'), i = pIdx(P.h);
    local(() => { ctx.fillStyle = shadow ? '#000' : '#565e66'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(-4, s * 38, 14, 3, 0, 0, TAU); ctx.fill(); } ctx.fillStyle = shadow ? '#000' : '#23282d'; ctx.fillRect(20, 5, 9, 9); ctx.fillRect(23.4, 12, 3.2, 26); ctx.fillRect(22.4, 33, 5.2, 4); });
    if (ok) { ctx.save(); ctx.rotate(P.h); ctx.scale(1, k); ctx.rotate(-i / 32 * TAU); if (shadow) { const s = pvSil('v-jet', i, '#000'); if (s) ctx.drawImage(s, -50, -50, 100, 100); } else pvCell(ctx, 'v-jet', i, 0, 0, 100); ctx.restore(); }
    else local(() => { ctx.fillStyle = shadow ? '#000' : '#c8d0d8'; jetShape(); }); };
  ctx.save(); ctx.translate(P.x + 60, P.y + 90); ctx.globalAlpha = 0.28; body(true); ctx.restore();
  const p = G.player, want = gsAlive() && d2(P.x, y, p.x, p.y) < 60 * 60 ? 0.4 : 1; ctx.save(); ctx.translate(P.x, y); if (V25.on) ctx.scale(1, 1 / V25.KY); ctx.globalAlpha = want; body(false);
  local(() => { ctx.globalCompositeOperation = 'lighter'; for (const s of [-4, 4]) { const g = ctx.createLinearGradient(-41, 0, -66, 0); g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(0.3, 'rgba(255,150,60,.6)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-41, s - 2.2); ctx.lineTo(-60 - Math.random() * 7, s); ctx.lineTo(-41, s + 2.2); ctx.closePath(); ctx.fill(); }
    if (Math.sin(G.t * 7) > 0.2) for (const s of [-1, 1]) ctx.drawImage(lightSprite(s < 0 ? '255,74,58' : '106,255,138'), -16, s * 40 - 9, 18, 18); });
  ctx.restore();
}
function gsBeamFlat(q) { // the Canvas 2D beam: a pale gold column from the sky and a pool of light where it lands
  const on = Math.min(1, q.t * 5, (GSN.beam.T - q.t) * 5), fl = (1 + 0.07 * Math.sin(G.t * 47)) * Math.max(0, on), R = GSN.beam.r * q.k, y = q.y + v25Lift(groundZ(q.x, q.y)), top = viewTopY(60); ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [w, a, c] of [[R * 1.5, 0.3, '255,150,50'], [R * 0.75, 0.55, '255,205,110'], [R * 0.32, 1, '255,252,235']]) { const W = w * fl, g = ctx.createLinearGradient(q.x - W, 0, q.x + W, 0); g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(0.5, 'rgba(' + c + ',' + a + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = g; ctx.fillRect(q.x - W, top, W * 2, y - top); }
  const g = ctx.createRadialGradient(q.x, y, 0, q.x, y, R * 2.1); g.addColorStop(0, 'rgba(255,255,240,' + fl + ')'); g.addColorStop(0.3, 'rgba(255,214,120,' + 0.85 * fl + ')'); g.addColorStop(0.55, 'rgba(255,140,40,' + 0.4 * fl + ')'); g.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, y, R * 2.1, 0, TAU); ctx.fill(); ctx.restore();
}
gearOn('ground', vis => {
  const c = CM.ready; if (c && c.id === 'singular') { const t = beaconTarget(c); if (!t.reason) gsRing(t.x, t.y, GSN.well.R * tgtMul(), '190,175,255', 0.55, true); } // how far it reaches; the red circle is what hurts
  for (const b of G.beacons) if (b.landed && b.c.id === 'singular') gsRing(b.x, b.y, GSN.well.R * tgtMul(), '190,175,255', 0.55, true);
  for (const q of GS.wells) if (vis(q.x, q.y, 320)) gsWellGround(q);
  for (const q of GS.keys) if (vis(q.x, q.y, 120)) gsKeyGround(q);
  for (const q of GS.ships) { if (!q.out) gsRing(q.x, q.y, GSN.ship.R * q.k, '255,150,110', 0.25, true); if (!GS_FLAT() && P25.on) { const P = gsShipAt(q, q.t); if (inView(P.x, P.y, 420)) V25Q.add(POD25.TOP + 1, gsPlane25, q); } }
  const lit = g25On();
  for (const q of GS.beams) { const near = gsAlive() && d2(q.x, q.y, G.player.x, G.player.y) < (GSN.beam.r * q.k + 60) ** 2; gsRing(q.x, q.y, GSN.beam.r * q.k, near ? '255,70,40' : '255,190,90', near ? 0.95 : 0.6);
    if (lit) { const on = Math.min(1, q.t * 4, (GSN.beam.T - q.t) * 4); sky25Laser(q.x, q.y, q.t, 10 * q.k * Math.max(0.1, on)); for (const o of [-5, 0, 5]) sky25Column(q.x + o, q.y, '255,214,120', on); } }
  if (lit) for (const s of GS.shells) { const f = s.t / GSN.ship.fly, g = Math.max(0, f - 0.4), z0 = s.z0 + groundZ(s.x0, s.y0), z1 = groundZ(s.x, s.y) + 12; sky25Tracer(lerp(s.x0, s.x, g), lerp(s.y0, s.y, g), lerp(z0, z1, g), lerp(s.x0, s.x, f), lerp(s.y0, s.y, f), lerp(z0, z1, f), '255,190,90', 3.6); }
});
gearOn('air', vis => {
  for (const q of GS.wells) if (vis(q.x, q.y, 120)) gsWellBall(q);
  if (GS_FLAT()) for (const q of GS.ships) gsPlaneFlat(q);
  if (g25On()) return;
  for (const q of GS.beams) gsBeamFlat(q);
  if (GS.shells.length) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const s of GS.shells) { const f = s.t / GSN.ship.fly, g = Math.max(0, f - 0.35), Y = u => lerp(s.y0 + v25Lift(s.z0), s.y + v25Lift(12), u); for (const [w, col] of [[7, 'rgba(255,140,50,.45)'], [2.6, 'rgba(255,240,200,1)']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(lerp(s.x0, s.x, g), Y(g)); ctx.lineTo(lerp(s.x0, s.x, f), Y(f)); ctx.stroke(); } } ctx.restore(); }
});
gearOn('lights', (L, E, vis) => {
  for (const q of GS.wells) if (vis(q.x, q.y, 320)) { const f = Math.min(1, q.t * 2); L(q.x, q.y, 300, '150,120,255', 0.75 * f); L(q.x, q.y, 110, '230,215,255', 0.8 * f); E(q.x, q.y + v25Lift(groundZ(q.x, q.y) + 40), 62, '165,130,255', 0.6 * f); }
  for (const q of GS.keys) if (q.t >= 0) { const f = q.t / GSN.key.wait; L(q.x, q.y, 190, '255,130,60', 0.8 * f); E(q.x, q.y + v25Lift(groundZ(q.x, q.y)), 40, '255,120,50', 0.7 * f); }
  for (const q of GS.beams) { const k = g25On() ? 1 : 0.6; L(q.x, q.y, 340, '255,190,100', k); L(q.x, q.y, 110, '255,248,225', k); if (k < 1) E(q.x, q.y, 55, '255,200,110', 0.7); }
  for (const s of GS.shells) L(s.x, s.y, 70, '255,190,110', 0.4 * s.t / GSN.ship.fly);
  for (const q of GS.ships) { const P = gsShipAt(q, q.t); E(P.x - Math.cos(P.h) * 50, P.y - Math.sin(P.h) * 50 + v25Lift(V25.on ? groundZ(P.x, P.y) + POD25.JET : 0), 24, '255,160,80', 0.9); }
});
gearOn('screen', () => { // the pilot's readout: a line from the beam to the cursor and the seconds left
  for (const q of GS.beams) { if (q.tx === undefined) continue; const x = w2sx(q.x), y = w2sy(q.y, groundZ(q.x, q.y)), mx = mouse.sx, my = mouse.sy, left = Math.max(0, GSN.beam.T - q.t); ctx.save(); ctx.setLineDash([5, 7]); ctx.strokeStyle = 'rgba(255,214,130,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(mx, my); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(mx, my, 24, 0, TAU); ctx.stroke(); ctx.strokeStyle = left < 1.5 ? '#ff6a4a' : '#ffd67a'; ctx.beginPath(); ctx.arc(mx, my, 24, -Math.PI / 2, -Math.PI / 2 + TAU * left / GSN.beam.T); ctx.stroke();
    ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = '#ffd67a'; const t = 'BEAM ' + left.toFixed(1); ctx.strokeText(t, mx, my + 42); ctx.fillText(t, mx, my + 42); ctx.restore(); }
});
