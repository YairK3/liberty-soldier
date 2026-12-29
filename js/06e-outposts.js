/* ===================== enemy installations (added 2026-12-10, round 6) =====================
   Enemy sites that change how you play, placed by genOutposts at the end of genWorld with their own RNG (the seeded layout and
   the points of interest never shift). Each shows as a faint "?" on the maps until you come within OUT_SEE (or a sounding mast is
   online, or it gives itself away), then gets its own glyph on the minimap and tactical map, a compass mark and an edge marker.
   'aa'      Flak Array (Tithe) / Burst-Pod Bed (Brood): a jet strike (any Falcon stratagem, Napalm Barrage) whose beacon lands
             within AA_R is shot down (outAirBlock, from triggerCallin). The red ring shows on the ground and the maps.
   'mortar'  Mortar Pit (Tithe) / Bile Mound (Brood): while you are MORT_MIN-MORT_MAX away and something has eyes on you (any
             hunting enemy with line of sight, or a watch tower tracking you: G.outSpot), lobs shells with a red ring telegraph.
   'watch'   Watch Pylon (Tithe) / Seer Lens (Coda): a sweeping light. If it holds you for ~1 s it calls a drop/rift on you at
             once (30 s cooldown) and keeps tracking you. Shoot the lamp out, or type the code at its console (E) to shut it off.
   'fort'    Redoubt (Tithe) / Brood Warren (Brood) / Glass Bastion (Coda): a walled camp (walls block walking, not shots;
             a jump pack hops them) with guards round a supply crate (E: samples, grenades, stims, ammo). Big from mission 4.
   aa, mortar and watch break to explosives (outBlast, from explode) or a demolition charge planted with E (5 s fuse).
   Hooks: genWorld (genOutposts) in 03; objStart (outStart), objInteract (outInteract), updateObjectives (updateOutposts),
   drawObjectives (drawOutposts), objLights (outLights), objPoints (outPoints), objMini (outMini), objTactical (outTactical)
   in 06b; explode (outBlast) and player bullets (outBullet) in 04-entities; triggerCallin (outAirBlock) in 05-callins;
   drawOutAir in 09-render (after drawCodaAir); compass and edge markers (via objPoints), briefing (outBrief) and result rows (outRows) in
   10-hud; endMission XP (outXp) in 06-mission. */
const OUT_SEE = 560, AA_R = 650, MORT_MAX = 1000, MORT_MIN = 220, WATCH_R = 540, WATCH_HALF = 0.42, OUT_FUSE = 5;
const OUT_HK = V25.on ? V25.KZ / V25.KY : 1; // flak heights are drawn as world y: what a unit of height is worth in the 2.5D view
const OUT_DEF = {
  aa: { hp: 600, solid: 34, col: '#ff6a4a', names: { tithe: 'Flak Array', bugs: 'Burst-Pod Bed' } },
  mortar: { hp: 520, solid: 30, col: '#ffb04a', names: { tithe: 'Mortar Pit', bugs: 'Bile Mound' } },
  watch: { hp: 260, solid: 20, col: '#ffd84a', names: { tithe: 'Watch Pylon', coda: 'Seer Lens' } },
  fort: { hp: 0, solid: 0, col: '#e8d8a8', names: { tithe: 'Redoubt', bugs: 'Brood Warren', coda: 'Glass Bastion' } }
};
const OUT_BRIEF = {
  aa: 'Shoots down jet strikes thrown inside its red ring. Explosives or a charge (E) destroy it.',
  mortar: 'Shells you from far off while any enemy can see you. Dodge the red rings; explosives or a charge (E).',
  watch: 'Calls reinforcements the moment its light holds you. Shoot the lamp or hack its console (E).',
  fort: 'Walled camp with guards round a supply crate: samples, grenades, stims and ammo.'
};
const outFac = w => w && w.faction === MACH_ID ? 'tithe' : w && w.faction === CODA_ID ? 'coda' : 'bugs';
const outName = q => OUT_DEF[q.k].names[q.fac] || OUT_DEF[q.k].names.tithe;
const outAirKind = c => !!c && (!!c.falcon || c.kind === 'napalm2');

/* glyphs (OBJ_ICON lives in 10-hud, which loads later) */
function outIcons() {
  if (typeof OBJ_ICON === 'undefined' || OBJ_ICON.oaa) return;
  OBJ_ICON.oaa = '<path d="M8 44h32l-4-10H12z"/><path d="M20 34l-8-26 4-1 8 25zM28 34l8-26-4-1-8 25z"/><path class="h" d="M6 10l4-6 4 6-4 2zM34 10l4-6 4 6-4 2zM20 4l4-4 4 4-4 3z"/>';
  OBJ_ICON.omortar = '<path d="M6 42c0-10 8-16 18-16s18 6 18 16z"/><path d="M19 30l8-24 6 2-8 24z"/><path class="h" d="M27 6l6 2-1 3-6-2zM12 40h24v2H12z"/>';
  OBJ_ICON.owatch = '<path d="M20 46h8l-2-30h-4z"/><path d="M14 10h20v8H14z"/><path class="h" d="M24 12l18-8v18z" opacity=".8"/><path class="h" d="M18 13h4v2h-4z"/>';
  OBJ_ICON.ofort = '<path d="M4 8h10v4h4V8h12v4h4V8h10v32H4z"/><path class="h" d="M18 26h12v14H18zM10 16h4v4h-4zM34 16h4v4h-4z"/>';
}
const OUT_ICON_KEY = { aa: 'oaa', mortar: 'omortar', watch: 'owatch', fort: 'ofort' };

/* ---------- generation (end of genWorld, own RNG) ---------- */
function outKinds(fac, level) {
  const k = ['fort'];
  if (level >= 4) k.push('fort');
  if (fac !== 'coda') { if (level >= 2) k.push('aa'); if (level >= 6) k.push('aa'); if (level >= 3) k.push('mortar'); if (level >= 7) k.push('mortar'); }
  if (fac !== 'bugs') { if (level >= 3) k.push('watch'); if (level >= (fac === 'coda' ? 4 : 6)) k.push('watch'); }
  return k;
}
function genOutposts(w, level) {
  const rnd = mulberry32((level * 48611) ^ 0x0a7b05), W = w.W, H = w.H, fac = outFac(w);
  const clear = (x, y, pad, noRock) => x > 240 && y > 240 && x < W - 240 && y < H - 240 &&
    (noRock || !w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + pad) ** 2)) && !w.pools.some(q => d2(x, y, q.x, q.y) < (q.r + pad) ** 2) &&
    !w.maws.some(m => d2(x, y, m.x, m.y) < (m.r + pad) ** 2) && !w.props.some(o => d2(x, y, o.x, o.y) < (pad + 50) ** 2);
  const E = w.evac, keys = [w.start, w.extract, w.tower, w.blackbox, w.gen, w.den, w.clutch, w.post, w.roost, w.heart, E, E && E.pad, E && E.path[1]]
    .concat(w.terminals, w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.nests, w.pois || []).filter(Boolean); // sabotage fuse rooms keep their gates clear
  w.outposts = [];
  let forts = 0;
  for (const k of outKinds(fac, level)) {
    const big = k === 'fort' && forts === 0 && level >= 4, R = big ? 135 : 100;
    for (let i = 0; i < 1500; i++) {
      const x = 320 + rnd() * (W - 640), y = 320 + rnd() * (H - 640), f = i < 400 ? 1 : i < 800 ? 0.8 : i < 1200 ? 0.62 : 0.5; // late tries relax the spacing
      if (arenaIn(w, x, y, R + 90)) continue; // 06f: the boss arena
      if (d2(x, y, w.start.x, w.start.y) < ((k === 'aa' ? 1350 : 1000) * f) ** 2) continue;
      if (k === 'aa' && d2(x, y, w.extract.x, w.extract.y) < (AA_R + 200) ** 2) continue; // never covers the landing pad
      if (keys.some(q => d2(x, y, q.x, q.y) < (500 * f) ** 2) || w.caches.some(c => d2(x, y, c.x, c.y) < (k === 'fort' ? R + 120 : 200) ** 2)) continue;
      if (w.outposts.some(q => d2(x, y, q.x, q.y) < (900 * f) ** 2)) continue;
      if (!clear(x, y, k === 'fort' ? R * 1.45 + 10 : f < 0.7 ? 70 : 90, k === 'fort')) continue;
      let cut = null;
      if (k === 'fort') { // a camp is built on cleared ground: it takes out the few rocks in its footprint (rock-heavy maps had no room)
        cut = w.rocks.filter(r => d2(x, y, r.x, r.y) < (r.r + R * 1.45 + 10) ** 2);
        if (cut.length > (f < 0.7 ? 8 : 4)) continue;
      }
      const q = { k, fac, x, y, ang: rnd() * TAU, found: false, done: false, dead: false };
      if (k === 'fort') { q.R = R; q.big = big; q.gap = (rnd() * 4) | 0; forts++; if (cut.length) outCutRocks(w, cut); }
      w.outposts.push(q); break;
    }
  }
}

function outCutRocks(w, cut) {
  w.rocks = w.rocks.filter(r => !cut.includes(r));
  for (const cell of w.grid) for (let i = cell.length - 1; i >= 0; i--) if (cut.includes(cell[i])) cell.splice(i, 1);
}

/* ---------- runtime setup (from objStart) ---------- */
function outStart(w) {
  outIcons();
  G.outDone = 0; G.outXp = 0; G.outShells = []; G.outCharges = []; G.outFlak = []; G.outSpot = false; G.outSpotT = 0;
  for (const q of w.outposts || []) {
    const D = OUT_DEF[q.k];
    Object.assign(q, { found: false, done: false, dead: false, flash: 0, hp: D.hp, max: D.hp, charge: null, ph: Math.random() * TAU });
    if (q.k === 'aa') { q.rot = q.ang; q.fireT = 0; q.tgt = null; }
    if (q.k === 'mortar') { q.cd = 3; q.kick = 0; q.aim = q.ang; q.warned = false; }
    if (q.k === 'watch') {
      q.sweep = q.ang; q.meter = 0; q.lock = 0; q.cd = 0; q.off = false; q.unlocked = false; q.losT = 0; q.seen = false;
      q.con = { x: q.x + Math.cos(q.ang + Math.PI) * 46, y: q.y + Math.sin(q.ang + Math.PI) * 46 };
      q.code = ''; for (let i = 0; i < 5; i++) q.code += 'UDLR'[(Math.random() * 4) | 0];
      q.head = outName(q).toUpperCase() + ' OVERRIDE';
    }
    if (q.k === 'fort') { q.open = false; q.openT = 0; q.walls = fortWalls(q); fortGuards(q); }
  }
}
function fortWalls(q) {
  const R = q.R, c = [[-R, -R], [R, -R], [R, R], [-R, R]], out = [];
  for (let s = 0; s < 4; s++) {
    const [ax, ay] = c[s], [bx, by] = c[(s + 1) % 4];
    if (s === q.gap) { // the gate: a gap in the middle of this side
      const mx = (ax + bx) / 2, my = (ay + by) / 2, ux = (bx - ax) / (2 * R), uy = (by - ay) / (2 * R), g = 44;
      out.push({ x0: q.x + ax, y0: q.y + ay, x1: q.x + mx - ux * g, y1: q.y + my - uy * g }, { x0: q.x + mx + ux * g, y0: q.y + my + uy * g, x1: q.x + bx, y1: q.y + by });
    } else out.push({ x0: q.x + ax, y0: q.y + ay, x1: q.x + bx, y1: q.y + by });
  }
  return out;
}
const fortGuardN = q => Math.max(2, Math.round((q.big ? 5 + Math.min(2, G.level / 4) : 3) * G.diff.group));
function outGuardRoom(w) { return G.tut ? 0 : (w.outposts || []).reduce((s, q) => s + (q.k === 'fort' ? fortGuardN(q) : 0), 0); }
function fortGuards(q) {
  if (G.tut) return;
  const pt = { wx: q.x, wy: q.y, members: [], alerted: false }; // a fixed post: never joins G.patrols, so it doesn't wander off
  const n = Math.min(fortGuardN(q), Math.round(G.maxAliens * 0.6) - (G.aliens.length - (G.coloN || 0))); // giant parts don't count; startMission keeps this room (outGuardRoom)
  for (let i = 0; i < n; i++) {
    const ox = rand(-q.R * 0.65, q.R * 0.65), oy = rand(-q.R * 0.65, q.R * 0.65);
    const a = spawnAlien(i === 0 && q.big && G.level >= 5 ? 'brute' : alienType(), q.x + ox, q.y + oy, false, true);
    if (a) { a.emerge = 0; a.patrol = pt; a.offX = ox; a.offY = oy; pushOut(a, a.r); pt.members.push(a); }
  }
  q.guards = pt;
}
function outLeft(w) { return (w.outposts || []).filter(q => !q.done).length; }
function outFind(q, near) {
  if (q.found) return; q.found = true;
  if (near) { msg('Enemy site: ' + outName(q), OUT_DEF[q.k].col); AU.play('ping'); }
}
function outClear(q, text) {
  q.done = true; G.outDone = (G.outDone || 0) + 1; G.outXp = (G.outXp || 0) + (q.k === 'fort' ? 40 : 30);
  msg(text, OUT_DEF[q.k].col); AU.play('sting');
}
function outKill(q) {
  if (q.dead) return;
  q.dead = true; q.hp = 0; outFind(q);
  if (q.charge) q.charge = null;
  for (let i = G.outCharges.length - 1; i >= 0; i--) if (G.outCharges[i].q === q) G.outCharges[i].q = null;
  if (G.termPanel && G.termPanel.t === q) G.termPanel = null;
  blastFx(q.x, q.y, 80); burst(q.x, q.y, 26, q.fac === 'bugs' ? '#ffb21e' : '#ffcf8a', 220, 0.8, 4); decal(q.x, q.y, 60, '', 4);
  addLight(q.x, q.y, 420, '255,190,120', 0.6, 1.2); AU.play('bigboom', 0, q.x, q.y); G.shake = Math.max(G.shake, 6);
  tb25Kill(q); // 2.5D (07s)
  if (!q.done) { G.carried.c += 1; outClear(q, outName(q) + ' destroyed (+1 sample)'); }
}
/* the living AA site covering a point, or null */
function outAAAt(x, y) {
  for (const q of G.world.outposts || []) if (q.k === 'aa' && !q.dead && d2(x, y, q.x, q.y) < AA_R * AA_R) return q;
  return null;
}
/* from triggerCallin: a jet strike thrown into flak cover is shot down. Returns true when it was. */
function outAirBlock(b) {
  if (!outAirKind(b.c) || G.tut) return false;
  const q = outAAAt(b.x, b.y); if (!q) return false;
  outFind(q); q.fireT = 2.4; q.tgt = { x: b.x, y: b.y };
  const ja = b.ang + Math.PI / 2, ca = Math.cos(ja), sa = Math.sin(ja);
  G.jets.push({ x: b.x, y: b.y, ang: ja, t: 0, max: 0.9 });
  AU.play('jet', ca >= 0 ? 1 : -1, b.x, b.y); AU.play('hmg', 0, q.x, q.y);
  for (let i = 0; i < 14; i++) { // flak bursts along the jet's run, then the hit
    const o = rand(-520, 260), side = rand(-60, 60);
    G.outFlak.push({ x: b.x + ca * o - sa * side, y: b.y + sa * o + ca * side, h: rand(170, 260) * OUT_HK, t: -rand(0, 0.7), max: 0.7, big: false });
  }
  G.outFlak.push({ x: b.x + ca * 60, y: b.y + sa * 60, h: 210 * OUT_HK, t: -0.42, max: 1.3, big: true, cx: b.x + ca * 380, cy: b.y + sa * 380 });
  msg(b.c.name + ' shot down: ' + outName(q) + ' covers that area', '#ff6a4a'); AU.play('err');
  return true;
}

/* E near a site (from objInteract) */
function outInteract(p) {
  const S = G.world.outposts; if (!S || G.tut) return false;
  for (const q of S) {
    if (q.k === 'watch' && !q.dead && !q.off && d2(p.x, p.y, q.con.x, q.con.y) < 44 * 44) { outFind(q); G.termPanel = { t: q, input: '', err: 0 }; AU.play('beep', 0); return true; }
    if (q.k === 'fort' && !q.open && d2(p.x, p.y, q.x, q.y) < 46 * 46) { fortLoot(q, p); return true; }
  }
  for (const q of S) {
    if (q.k === 'fort' || q.dead || q.off || q.charge) continue;
    const r = OUT_DEF[q.k].solid + 42;
    if (d2(p.x, p.y, q.x, q.y) < r * r) {
      const a = Math.atan2(p.y - q.y, p.x - q.x), s = OUT_DEF[q.k].solid + 4;
      q.charge = { x: q.x + Math.cos(a) * s, y: q.y + Math.sin(a) * s, t: OUT_FUSE, q, beep: 0 };
      G.outCharges.push(q.charge); outFind(q);
      msg('Charge set: ' + OUT_FUSE + ' s, get clear', '#ffd23c'); AU.play('minearm', 0, q.x, q.y);
      return true;
    }
  }
  return false;
}
function fortLoot(q, p) {
  q.open = true; outFind(q);
  const c = q.big ? 3 : 2; G.carried.c += c; if (q.big) G.carried.r += 1;
  p.nades = Math.max(p.nades, maxNades()); p.stims = Math.max(p.stims, maxStims());
  for (const wp of p.weapons) if (wp) wp.mags = Math.min(wp.def.maxMags, wp.mags + Math.ceil(wp.def.maxMags / 2));
  burst(q.x, q.y, 18, '#ffe08a', 140, 0.6, 3); AU.play('podopen', 0, q.x, q.y); AU.play('pickup');
  outClear(q, outName(q) + ' looted: +' + c + ' samples' + (q.big ? ', +1 rare' : '') + ', grenades, stims, ammo');
}

/* ---------- per frame (from updateObjectives) ---------- */
function updateOutposts(dt, alive) {
  const w = G.world, S = w.outposts; if (!S || !S.length) return;
  const p = G.player;
  if ((G.outSpotT -= dt) <= 0) { // does anything have eyes on the soldier? (mortars need a spotter)
    G.outSpotT = 0.4; G.outSpot = false;
    if (alive && !G.tut) {
      for (const a of G.aliens) if (a.hp > 0 && a.aggro && a.los && !a.tut && d2(a.x, a.y, p.x, p.y) < 750 * 750) { G.outSpot = true; break; }
      if (!G.outSpot) for (const q of S) if (q.k === 'watch' && q.lock > 0 && !q.dead && !q.off) { G.outSpot = true; break; }
    }
  }
  for (const q of S) {
    const dd = d2(p.x, p.y, q.x, q.y);
    if (!q.found && alive && (dd < OUT_SEE * OUT_SEE || G.poiScan)) outFind(q, dd < OUT_SEE * OUT_SEE);
    if (q.flash > 0) q.flash -= dt;
    if (q.k === 'fort') { if (dd < (q.R + 260) ** 2) fortCollide(q); if (q.open) q.openT = Math.min(1, q.openT + dt * 2); continue; }
    if (q.dead) continue;
    if (dd < 1400 * 1400) solidRing(q.x, q.y, OUT_DEF[q.k].solid);
    if (G.tut) continue;
    if (q.k === 'aa') { q.rot += dt * (q.fireT > 0 ? 3 : 0.5); if (q.fireT > 0) { q.fireT -= dt; if (Math.random() < dt * 9) AU.play('hmg', 0, q.x, q.y); } }
    else if (q.k === 'mortar') outMortar(q, dt, p, alive, dd);
    else if (q.k === 'watch') outWatch(q, dt, p, alive, dd);
  }
  // demolition charges
  for (let i = G.outCharges.length - 1; i >= 0; i--) {
    const c = G.outCharges[i]; c.t -= dt; c.beep -= dt;
    if (c.beep <= 0) { c.beep = c.t < 1.5 ? 0.15 : 0.5; AU.play('beep', 2, c.x, c.y); }
    if (c.t > 0) continue;
    G.outCharges.splice(i, 1); if (c.q) c.q.charge = null;
    G.blastSrc = 'your demolition charge'; fx2Kind('b'); explode(c.x, c.y, 100, 1500, true); G.blastSrc = null;
  }
  // mortar shells in flight
  for (let i = G.outShells.length - 1; i >= 0; i--) {
    const s = G.outShells[i]; s.t += dt;
    if (!s.bug && !s.whistled && s.t >= s.flight - 0.8) { s.whistled = true; AU.play('whistle', 0, s.tx, s.ty); }
    if (s.t < s.flight) continue;
    G.outShells.splice(i, 1);
    if (shieldBlocks(s.tx, s.ty)) { burst(s.tx, s.ty, 12, '#9fe8ff', 120, 0.4, 3); AU.play('shieldhit', 0, s.tx, s.ty); continue; }
    if (s.bug) outBileHit(s); else machBlast(s.tx, s.ty, 74, 48, 'a mortar shell');
  }
  for (let i = G.outFlak.length - 1; i >= 0; i--) {
    const f = G.outFlak[i], was = f.t; f.t += dt;
    if (was < 0 && f.t >= 0) { AU.play(f.big ? 'boom' : 'pops', 0, f.x, f.y); addLight(f.x, f.y - f.h * 0.4, f.big ? 380 : 160, '255,170,90', f.big ? 0.5 : 0.2, 1); if (f.big) { G.shake = Math.max(G.shake, 3); burst(f.x, f.y - f.h, 22, '#ffb060', 200, 0.8, 4); } }
    if (f.big && f.t > 0) { // the burning wreck falls toward its crash point
      const k = Math.min(1, f.t / f.max);
      if (Math.random() < 0.8) { const q = part(lerp(f.x, f.cx, k), lerp(f.y, f.cy, k) - f.h * (1 - k), rand(-10, 10), rand(-20, 0), rand(0.8, 1.4), rand(6, 10), 'rgba(60,54,50,.5)', 0.96, 16); q.kind = 3; }
      if (f.t >= f.max && !f.crashed) { f.crashed = true; blastFx(f.cx, f.cy, 50); decal(f.cx, f.cy, 40, '', 4); AU.play('crash', 0, f.cx, f.cy); }
    }
    if (f.t > f.max + 0.1) G.outFlak.splice(i, 1);
  }
}
function fortCollide(q) {
  const p = G.player, pr = 7;
  const push = (e, r) => {
    for (const s of q.walls) {
      const vx = s.x1 - s.x0, vy = s.y1 - s.y0, l2 = vx * vx + vy * vy, t = clamp(((e.x - s.x0) * vx + (e.y - s.y0) * vy) / l2, 0, 1);
      const cx = s.x0 + vx * t, cy = s.y0 + vy * t, dx = e.x - cx, dy = e.y - cy, dd = dx * dx + dy * dy, rr = r + pr;
      if (dd < rr * rr) { const d = Math.sqrt(dd) || 1; e.x = cx + dx / d * rr; e.y = cy + dy / d * rr; }
    }
    tb25Push(q, e, r); // 07s
  };
  if (!p.dead && p.dropT <= 0 && !(p.jumpT > 0) && !p.car && !p.mech) push(p, p.r);
  queryAliens(q.x, q.y, q.R * 1.5 + 40);
  for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp > 0 && !a.d.fly && !a.under) push(a, a.r); }
}
function outMortar(q, dt, p, alive, dd) {
  q.kick = Math.max(0, q.kick - dt * 2.5);
  if (!alive || dd > MORT_MAX * MORT_MAX || dd < MORT_MIN * MORT_MIN || !G.outSpot) { q.cd = Math.max(q.cd, 1.6); return; }
  q.aim += clamp(angDiff(q.aim, Math.atan2(p.y - q.y, p.x - q.x)), -2 * dt, 2 * dt);
  if ((q.cd -= dt) > 0) return;
  q.cd = Math.max(3.6, 6.2 - lvlScale(G.level) * 0.15);
  const n = q.fac === 'tithe' && G.level >= 6 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, r = 25 + Math.random() * 70, lead = 0.55;
    const tx = p.x + p.vx * lead + Math.cos(a) * r, ty = p.y + p.vy * lead + Math.sin(a) * r, dist = Math.hypot(tx - q.x, ty - q.y);
    G.outShells.push({ sx: q.x + Math.cos(q.aim) * 18, sy: q.y + Math.sin(q.aim) * 18, tx, ty, t: -i * 0.5, flight: 2.2 + dist / 1800, bug: q.fac === 'bugs' });
  }
  q.kick = 1; outFind(q);
  const mx = q.x + Math.cos(q.aim) * 22, my = q.y + Math.sin(q.aim) * 22;
  if (q.fac === 'bugs') { if (!site25Spit(q)) burst(mx, my, 10, '#ffb21e', 120, 0.5, 3); AU.play('acid', 0, q.x, q.y); }
  else { if (!tb25Fire(q)) { G.booms.push({ x: mx, y: my, r: 26, t: 0, max: 0.22 }); burst(mx, my, 8, '#c8bca8', 120, 0.6, 3); addLight(mx, my, 200, '255,200,130', 0.2, 1); } AU.play('mortar', 0, q.x, q.y); }
  if (!q.warned) { q.warned = true; msg(outName(q) + ' is shelling you: break line of sight or destroy it', OUT_DEF.mortar.col); }
}
function outBileHit(s) {
  const pl = G.player;
  if (!pl.dead && d2(pl.x, pl.y, s.tx, s.ty) < (66 + pl.r) ** 2) { G.stat.bile = 1.2; const hp0 = pl.hp; G.hitBy = 'a bile mound'; hurtPlayer(32, false, s.tx, s.ty); G.hitBy = null; if (!pl.dead) injHit(hp0 - pl.hp, 'bile'); }
  G.puddles.push({ x: s.tx, y: s.ty, r: 60, life: 5, max: 5 });
  burst(s.tx, s.ty, 18, '#ffb21e', 170, 0.6, 3.5); decal(s.tx, s.ty, 48, 'rgba(230,150,20,.4)', 1); AU.play('acid', 0, s.tx, s.ty); AU.play('boom', 0, s.tx, s.ty);
}
function outWatch(q, dt, p, alive, dd) {
  if (q.unlocked && !q.off) { // hacked: lights out
    q.off = true; q.lock = 0; q.meter = 0; if (G.termPanel && G.termPanel.t === q) G.termPanel = null;
    G.carried.c += 1; outClear(q, outName(q) + ' shut down (+1 sample)'); return;
  }
  if (G.termPanel && G.termPanel.t === q && (!alive || d2(p.x, p.y, q.con.x, q.con.y) > 90 * 90)) G.termPanel = null;
  const toP = Math.atan2(p.y - q.y, p.x - q.x);
  if (q.lock > 0) { q.lock -= dt; q.sweep += clamp(angDiff(q.sweep, toP), -3 * dt, 3 * dt); }
  else q.sweep += clamp(angDiff(q.sweep, q.ang + Math.sin(G.t * 0.55 + q.ph) * 1.4), -1.2 * dt, 1.2 * dt);
  q.cd = Math.max(0, q.cd - dt);
  let seen = false;
  if (alive && dd < WATCH_R * WATCH_R && Math.abs(angDiff(q.sweep, toP)) < WATCH_HALF) {
    if ((q.losT -= dt) <= 0) { q.losT = 0.2; q.seen = lineOfSight(q.x, q.y, p.x, p.y); }
    seen = q.seen;
  }
  if (seen) q.meter += dt * (p.proneT > 0 || p.diveT > 0 ? 0.55 : 1) * (1.4 - 0.7 * Math.sqrt(dd) / WATCH_R) * (G.departed ? 1 : 1);
  else q.meter = Math.max(0, q.meter - dt * 0.5);
  if (seen && q.lock > 0) q.lock = Math.max(q.lock, 2.5);
  if (q.meter >= 1) {
    q.meter = 0; q.lock = 6; outFind(q);
    if (q.cd <= 0) {
      q.cd = 30;
      const a = Math.atan2(q.y - p.y, q.x - p.x) + rand(-0.6, 0.6), bx = p.x + Math.cos(a) * 260, by = p.y + Math.sin(a) * 260;
      startBreach(bx, by, Math.round((8 + lvlScale(G.level) * 1.2) * G.diff.group));
      msg(outName(q) + ' spotted you: reinforcements inbound', OUT_DEF.watch.col); AU.play('alarm', 0, q.x, q.y);
      queryAliens(p.x, p.y, 520);
      for (let i = 0; i < nearN; i++) { const b = G.aliens[NEAR[i]]; if (b.hp > 0 && !b.tut) { b.aggro = true; b.spotted = true; b.alertT = 0.8; b.unseen = 0; } }
    } else AU.play('lockon', 0, q.x, q.y);
  }
}
/* blasts break sites (from explode) */
function outBlast(x, y, r, dmg) {
  for (const q of G.world.outposts || []) {
    if (q.k === 'fort' || q.dead) continue;
    const s = OUT_DEF[q.k].solid, d = Math.hypot(x - q.x, y - q.y); if (d > r + s) continue;
    q.hp -= dmg * (1 - 0.5 * clamp(d / (r + s), 0, 1)); q.flash = 0.15; outFind(q);
    if (q.hp <= 0) outKill(q);
  }
}
/* player bullets (from updateBullets): the watch lamp can be shot out; AA and mortar shrug off small arms (heavy rounds bite) */
function outBullet(b) {
  for (const q of G.world.outposts || []) {
    if (q.k === 'fort' || q.dead) continue;
    const s = OUT_DEF[q.k].solid; if (d2(b.x, b.y, q.x, q.y) > s * s) continue;
    if (b.flame) return false;
    if (b.blast) return true; // rockets burst on the site (explode then calls outBlast)
    q.flash = 0.08; outFind(q);
    if (q.k === 'watch') { if (!q.off) q.lock = Math.max(q.lock, 2); q.hp -= b.dmg * (b.pen >= 2 ? 1 : 0.5); burst(b.x, b.y, 4, '#ffe8a0', 90, 0.25, 2); }
    else if ((b.pen || 0) >= 4) q.hp -= b.dmg * 0.6;
    else sparkHit(b.x, b.y, b.vx, b.vy, 3, 'a');
    if (q.hp <= 0) outKill(q);
    return true;
  }
  return false;
}

/* ---------- HUD, results, briefing ---------- */
function outPoints(out) { for (const q of G.world.outposts || []) if (q.found && !q.done) out.push([q.x, q.y, OUT_DEF[q.k].col, outName(q).toUpperCase(), 0, 'out']); }
function outRows() { const S = G.world && G.world.outposts; return S && S.length ? [['Enemy sites cleared', G.outDone || 0, '']] : []; }
function outXp() { return G.outXp || 0; }
function outBrief(objRow) {
  const S = G.world && G.world.outposts; if (!S || !S.length) return '';
  outIcons();
  let h = '';
  for (const k of ['aa', 'mortar', 'watch', 'fort']) {
    const L = S.filter(q => q.k === k); if (!L.length) continue;
    h += objRow('o opt', OUT_ICON_KEY[k], (L.length > 1 ? L.length + ' × ' : '') + outName(L[0]), OUT_BRIEF[k], 'Site');
  }
  return h;
}

/* ---------- map glyphs ---------- */
function outGlyph(c, k, x, y, s, col) {
  c.fillStyle = col; c.strokeStyle = col; c.lineWidth = Math.max(1, s * 0.35);
  if (k === 'aa') { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y + s * 0.8); c.lineTo(x - s, y + s * 0.8); c.closePath(); c.fill(); }
  else if (k === 'mortar') { c.beginPath(); c.arc(x, y + s * 0.4, s * 0.8, Math.PI, TAU); c.fill(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * 0.7, y - s); c.stroke(); }
  else if (k === 'watch') { c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x, y - s * 1.1, x + s, y); c.quadraticCurveTo(x, y + s * 1.1, x - s, y); c.fill(); c.fillStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.arc(x, y, s * 0.35, 0, TAU); c.fill(); }
  else { c.strokeRect(x - s, y - s, s * 2, s * 2); c.fillRect(x - s * 0.35, y - s * 0.35, s * 0.7, s * 0.7); }
}
function outMini(c, k, pulse) {
  const S = G.world.outposts; if (!S) return;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 9px "Barlow Condensed", sans-serif';
  for (const q of S) {
    const x = q.x * k, y = q.y * k;
    if (!q.found) { c.fillStyle = 'rgba(255,150,130,.45)'; c.fillText('?', x, y + 0.5); continue; }
    if (q.k === 'aa' && !q.dead) { c.strokeStyle = 'rgba(255,90,70,' + (0.35 + 0.25 * pulse) + ')'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.arc(x, y, AA_R * k, 0, TAU); c.stroke(); c.setLineDash([]); c.fillStyle = 'rgba(255,70,50,.07)'; c.fill(); }
    c.globalAlpha = q.done ? 0.4 : 1;
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, y, 4.6, 0, TAU); c.fill();
    outGlyph(c, q.k, x, y, 2.6, q.done ? '#9aa2aa' : OUT_DEF[q.k].col);
    c.globalAlpha = 1;
  }
}
function outTactical(c, ox, oy, k, label, pulse) {
  const S = G.world.outposts; if (!S) return;
  for (const q of S) {
    const x = ox + q.x * k, y = oy + q.y * k, D = OUT_DEF[q.k];
    if (!q.found) { c.font = '800 16px "Barlow Condensed", sans-serif'; c.fillStyle = 'rgba(255,150,130,.5)'; c.fillText('?', x, y + 5); continue; }
    if (q.k === 'aa' && !q.dead) { c.strokeStyle = 'rgba(255,90,70,.7)'; c.lineWidth = 1.5; c.setLineDash([6, 5]); c.beginPath(); c.arc(x, y, AA_R * k, 0, TAU); c.stroke(); c.setLineDash([]); c.fillStyle = 'rgba(255,70,50,.08)'; c.fill(); }
    c.globalAlpha = q.done ? 0.5 : 1;
    c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill();
    outGlyph(c, q.k, x, y, 5, q.done ? '#9aa2aa' : D.col);
    c.font = '700 13px "Barlow Condensed", sans-serif';
    label(outName(q).toUpperCase() + (q.done ? ' ✓' : q.k === 'aa' ? ' · NO JETS' : ''), x, y - 13, q.done ? '#9aa2aa' : D.col);
    c.globalAlpha = 1;
  }
}

/* ---------- world drawing (from drawObjectives, under the bugs) ---------- */
function outLabel(q, txt, dy, col) {
  ctx.textAlign = 'center'; ctx.font = '700 12px "Barlow Condensed", sans-serif';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(txt, q.x, q.y + dy); ctx.fillStyle = col || OUT_DEF[q.k].col; ctx.fillText(txt, q.x, q.y + dy);
}
function outText(q, dd) { // a site's label and its colour; dd = squared distance to the soldier
  const p = G.player, nm = outName(q).toUpperCase(), near = dd < (OUT_DEF[q.k].solid + 42) ** 2;
  if (q.k === 'fort') return [q.open ? nm + ' · LOOTED' : dd < 46 * 46 ? '[E] OPEN THE CRATE' : nm + ' · SUPPLY CRATE', q.open ? '#9aa2aa' : '#ffe08a'];
  if (q.k === 'watch') return [q.off ? nm + ' · OFF' : d2(p.x, p.y, q.con.x, q.con.y) < 44 * 44 ? '[E] HACK THE CONSOLE' : near && !q.charge ? '[E] PLANT CHARGE' : nm + ' · SHOOT THE LAMP', OUT_DEF[q.k].col];
  return [q.charge ? 'CHARGE SET · GET CLEAR' : near ? '[E] PLANT CHARGE' : nm + (q.k === 'aa' ? ' · NO JETS NEARBY' : ' · EXPLOSIVES'), OUT_DEF[q.k].col];
}
function drawOutposts(vis) {
  const S = G.world.outposts; if (!S) return;
  const p = G.player, t = G.t;
  for (const q of S) {
    const dd = d2(p.x, p.y, q.x, q.y);
    if (site25Draw(q, dd, vis) || tb25Site(q, dd, vis)) continue; // 2.5D: the Swarm's sites (07r), the Tithe's (07s)
    if (q.k === 'aa' && !q.dead && q.found && dd < (AA_R + 500) ** 2) { // the flak cover ring
      ctx.strokeStyle = 'rgba(255,80,60,' + (0.3 + 0.12 * Math.sin(t * 2)) + ')'; ctx.lineWidth = 3; ctx.setLineDash([22, 14]); ctx.lineDashOffset = -t * 12;
      ctx.beginPath(); ctx.arc(q.x, q.y, AA_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    if (q.k === 'watch' && !q.dead && !q.off && vis(q.x, q.y, WATCH_R + 20)) drawWatchCone(q);
    if (q.k === 'fort') { if (vis(q.x, q.y, q.R + 60)) drawFort(q, dd); continue; }
    if (!vis(q.x, q.y, 90)) continue;
    v25Put(q.k === 'aa' ? drawAA : q.k === 'mortar' ? drawMortarSite : drawWatch, q);
    if (q.flash > 0) { ctx.strokeStyle = 'rgba(255,230,180,' + q.flash * 4 + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, q.y, OUT_DEF[q.k].solid + 4, 0, TAU); ctx.stroke(); }
    if (!q.dead && dd < 330 * 330 && !G.termPanel) {
      const txt = outText(q, dd)[0];
      if (!q.off || q.k !== 'watch' || dd < 200 * 200) outLabel(q, txt, -54);
      if (q.hp < q.max && q.k !== 'watch' || (q.k === 'watch' && q.hp < q.max && !q.off)) { const f = clamp(q.hp / q.max, 0, 1); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(q.x - 24, q.y - 48, 48, 4); ctx.fillStyle = OUT_DEF[q.k].col; ctx.fillRect(q.x - 24, q.y - 48, 48 * f, 4); }
    }
  }
  for (const c of G.outCharges) { // demolition charges: a blinking block
    if (V25.on) { v25Put(drawSiteCharge25, c); continue; } // 07r-sites25
    const on = Math.sin(t * (c.t < 1.5 ? 40 : 14)) > 0;
    ctx.fillStyle = '#3a3226'; ctx.fillRect(c.x - 6, c.y - 4, 12, 8); ctx.fillStyle = on ? '#ff4a2a' : '#5a1a10'; ctx.fillRect(c.x - 2, c.y - 2, 4, 4);
    ctx.strokeStyle = 'rgba(255,90,60,' + (0.3 + 0.3 * (on ? 1 : 0)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y, 100, 0, TAU); ctx.stroke();
  }
  for (const s of G.outShells) { // mortar telegraphs: a red ring that fills as the shell comes down
    if (s.t < 0 || !vis(s.tx, s.ty, 90)) continue;
    const f = clamp(s.t / s.flight, 0, 1), R = s.bug ? 66 : 74, col = s.bug ? '255,170,40' : '255,60,40';
    if (V25.on) { ctx.save(); ctx.translate(0, v25Lift(groundZ(s.tx, s.ty))); }
    ctx.fillStyle = 'rgba(' + col + ',' + (0.1 + 0.22 * f) + ')'; ctx.beginPath(); ctx.arc(s.tx, s.ty, R * f, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(' + col + ',' + (0.55 + 0.4 * Math.sin(t * (8 + f * 20))) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(s.tx, s.ty, R, 0, TAU); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.tx - 10, s.ty); ctx.lineTo(s.tx + 10, s.ty); ctx.moveTo(s.tx, s.ty - 10); ctx.lineTo(s.tx, s.ty + 10); ctx.stroke();
    if (V25.on) ctx.restore();
  }
}
function drawWatchCone(q) {
  const a = q.sweep, alert = q.lock > 0, m = q.meter || 0, col = q.fac === 'coda' ? (alert ? '255,90,160' : '200,150,255') : alert ? '255,70,50' : '255,230,140';
  const g = ctx.createRadialGradient(q.x, q.y, 10, q.x, q.y, WATCH_R);
  g.addColorStop(0, 'rgba(' + col + ',' + (0.28 + m * 0.2) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.arc(q.x, q.y, WATCH_R, a - WATCH_HALF, a + WATCH_HALF); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(' + col + ',' + (0.25 + m * 0.5) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawAA(q) {
  const t = G.t, dead = q.dead;
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(q.x + 6, q.y + 8, 52, 44, 0, 0, TAU); ctx.fill();
  if (q.fac === 'bugs') { // Burst-Pod Bed: a resin mound with swollen flak pods round a stalk
    ctx.fillStyle = dead ? '#3a2c26' : '#5a3a3e'; ctx.beginPath(); ctx.ellipse(q.x, q.y, 46, 40, q.ang, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,10,.6)'; ctx.lineWidth = 2; ctx.stroke();
    for (let k = 0; k < 6; k++) {
      const a = q.ang + k / 6 * TAU, px = q.x + Math.cos(a) * 26, py = q.y + Math.sin(a) * 22, pu = dead ? 0 : 0.5 + 0.5 * Math.sin(t * 3 + k * 1.3 + (q.fireT > 0 ? t * 10 : 0));
      ctx.fillStyle = dead ? '#2a201c' : '#8a4a2a'; ctx.beginPath(); ctx.arc(px, py, 11 + pu * 1.5, 0, TAU); ctx.fill();
      if (!dead) { const g = ctx.createRadialGradient(px - 2, py - 3, 1, px, py, 10); g.addColorStop(0, 'rgba(255,220,120,.95)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 9, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = 'rgba(30,14,10,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(px, py, 11 + pu * 1.5, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = dead ? '#2a201c' : '#6e3e4a'; ctx.beginPath(); ctx.arc(q.x, q.y, 12, 0, TAU); ctx.fill();
    if (!dead) { ctx.fillStyle = '#ffb060'; ctx.beginPath(); ctx.arc(q.x, q.y, 4 + Math.sin(t * 5) * 1.2, 0, TAU); ctx.fill(); }
    return;
  }
  // Flak Array: an octagonal pad, a turret with four barrels, warning lamps
  ctx.fillStyle = dead ? '#3a3836' : '#6e6c66'; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; ctx.lineTo(q.x + Math.cos(a) * 46, q.y + Math.sin(a) * 46); } ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#26241f'; ctx.lineWidth = 2; ctx.stroke();
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, x = q.x + Math.cos(a) * 40, y = q.y + Math.sin(a) * 40; ctx.fillStyle = k % 2 ? '#e0b030' : '#1c1c1c'; ctx.fillRect(x - 3, y - 3, 6, 6); }
  for (const s of [-1, 1]) { ctx.fillStyle = '#4a4e44'; ctx.fillRect(q.x + s * 30 - 7, q.y + 22, 14, 10); ctx.fillStyle = '#c8a030'; ctx.fillRect(q.x + s * 30 - 7, q.y + 22, 14, 2); } // ammo boxes
  if (dead) { ctx.fillStyle = '#1e1c1a'; ctx.beginPath(); ctx.arc(q.x, q.y, 20, 0, TAU); ctx.fill(); for (let k = 0; k < 4; k++) { const a = q.rot + k * 1.7; ctx.strokeStyle = '#2a2826'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + Math.cos(a) * 30, q.y + Math.sin(a) * 26); ctx.stroke(); } return; }
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
  ctx.fillStyle = '#4c535a'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.fill(); ctx.strokeStyle = '#1e2226'; ctx.lineWidth = 2; ctx.stroke();
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.rotate(k * Math.PI / 2);
    const kb = q.fireT > 0 ? Math.abs(Math.sin(t * 30 + k)) * 4 : 0;
    ctx.fillStyle = '#23272b'; ctx.fillRect(10 - kb, -5, 26, 3.5); ctx.fillRect(10 - kb, 1.5, 26, 3.5);
    ctx.fillStyle = '#5c646c'; ctx.fillRect(10 - kb, -5, 26, 1.2);
    ctx.restore();
  }
  ctx.fillStyle = '#6a737c'; ctx.beginPath(); ctx.roundRect(-11, -11, 22, 22, 4); ctx.fill();
  ctx.fillStyle = '#ff3b2e'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
  ctx.restore();
  const bl = Math.sin(t * 4 + q.ph) > 0;
  for (const [sx, sy] of [[-36, -16], [36, -16]]) { ctx.fillStyle = bl ? '#ff4a3a' : '#5a1a14'; ctx.beginPath(); ctx.arc(q.x + sx, q.y + sy, 3, 0, TAU); ctx.fill(); }
}
function drawMortarSite(q) {
  const t = G.t, dead = q.dead, bug = q.fac === 'bugs';
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(q.x + 5, q.y + 7, 46, 38, 0, 0, TAU); ctx.fill();
  if (bug) { // Bile Mound: a swollen mound with a glowing vent that heaves when it fires
    const pu = dead ? 0 : q.kick * 4 + Math.sin(t * 2.2 + q.ph) * 1.5;
    const g = ctx.createRadialGradient(q.x - 10, q.y - 12, 4, q.x, q.y, 44); g.addColorStop(0, dead ? '#3a3020' : '#8a6a3a'); g.addColorStop(1, dead ? '#1e1a14' : '#4a3424');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(q.x, q.y, 40 + pu, 34 + pu, q.ang, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(20,12,6,.6)'; ctx.lineWidth = 2; ctx.stroke();
    for (let k = 0; k < 5; k++) { const a = q.ang + k * 1.3; ctx.strokeStyle = 'rgba(30,18,10,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(q.x + Math.cos(a) * 14, q.y + Math.sin(a) * 12); ctx.quadraticCurveTo(q.x + Math.cos(a + 0.3) * 26, q.y + Math.sin(a + 0.3) * 22, q.x + Math.cos(a) * 36, q.y + Math.sin(a) * 30); ctx.stroke(); }
    const vx = q.x + Math.cos(q.aim) * 6, vy = q.y + Math.sin(q.aim) * 6;
    ctx.fillStyle = '#1a0e06'; ctx.beginPath(); ctx.ellipse(vx, vy, 13, 10, q.aim, 0, TAU); ctx.fill();
    if (!dead) { const vg = ctx.createRadialGradient(vx, vy, 1, vx, vy, 12); vg.addColorStop(0, 'rgba(255,230,120,' + (0.7 + q.kick * 0.3) + ')'); vg.addColorStop(1, 'rgba(255,140,20,0)'); ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(vx, vy, 12, 0, TAU); ctx.fill(); }
    return;
  }
  // Mortar Pit: a sandbag ring, a baseplate and a tube that turns toward you, shells stacked
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, sx = q.x + Math.cos(a) * 38, sy = q.y + Math.sin(a) * 38; ctx.fillStyle = dead ? '#3e382c' : k % 2 ? '#7a6a4a' : '#8c7b58'; ctx.beginPath(); ctx.ellipse(sx, sy, 10, 6.5, a + Math.PI / 2, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(40,30,16,.6)'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.fillStyle = dead ? '#2a2826' : '#4a4e52'; ctx.beginPath(); ctx.arc(q.x, q.y, 24, 0, TAU); ctx.fill();
  const ra = q.ang + Math.PI * 0.8;
  for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(q.x + Math.cos(ra) * 18 + k * 4, q.y + Math.sin(ra) * 18 - k * 3); ctx.rotate(ra); ctx.fillStyle = '#6a6e52'; ctx.fillRect(-6, -2.5, 12, 5); ctx.fillStyle = '#c83a28'; ctx.fillRect(3, -2.5, 2, 5); ctx.restore(); }
  if (dead) { ctx.strokeStyle = '#1e1c1a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(q.x - 4, q.y + 3); ctx.lineTo(q.x + Math.cos(q.aim + 0.8) * 26, q.y + Math.sin(q.aim + 0.8) * 26); ctx.stroke(); return; }
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.aim);
  const kb = q.kick * 5;
  ctx.fillStyle = '#2c3034'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1c1f22'; ctx.fillRect(-kb, -6, 30, 12); ctx.fillStyle = '#545c64'; ctx.fillRect(-kb, -6, 30, 3);
  ctx.fillStyle = '#0c0c0c'; ctx.beginPath(); ctx.arc(30 - kb, 0, 5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#3a4046'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(8, -5); ctx.lineTo(16, -14); ctx.moveTo(8, 5); ctx.lineTo(16, 14); ctx.stroke(); // bipod
  ctx.restore();
  ctx.fillStyle = Math.sin(t * 3 + q.ph) > 0 ? '#ff4a3a' : '#5a1a14'; ctx.beginPath(); ctx.arc(q.x - 20, q.y - 20, 2.5, 0, TAU); ctx.fill();
}
function drawWatch(q) {
  const t = G.t, coda = q.fac === 'coda', dead = q.dead, off = q.off, live = !dead && !off;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(q.x + 14, q.y + 12, 30, 22, 0.4, 0, TAU); ctx.fill();
  // the console
  const c = q.con, near = d2(G.player.x, G.player.y, c.x, c.y) < 44 * 44;
  if (coda) { ctx.fillStyle = dead ? '#2a2236' : '#4a3a66'; ctx.beginPath(); ctx.moveTo(c.x, c.y - 12); ctx.lineTo(c.x + 10, c.y); ctx.lineTo(c.x, c.y + 12); ctx.lineTo(c.x - 10, c.y); ctx.closePath(); ctx.fill(); ctx.fillStyle = live ? (near ? '#ffffff' : '#c08cff') : '#3a2a4a'; ctx.beginPath(); ctx.arc(c.x, c.y, 3.5, 0, TAU); ctx.fill(); }
  else { ctx.fillStyle = dead ? '#2a2826' : '#3a4048'; ctx.fillRect(c.x - 10, c.y - 8, 20, 16); ctx.strokeStyle = '#16181a'; ctx.lineWidth = 1.5; ctx.strokeRect(c.x - 10, c.y - 8, 20, 16); ctx.fillStyle = live ? (near ? '#fff2a0' : Math.sin(t * 5) > 0 ? '#ffd84a' : '#7a6a1a') : off ? '#5aff8a' : '#2a2a2a'; ctx.fillRect(c.x - 6, c.y - 4, 12, 6); }
  ctx.strokeStyle = 'rgba(30,30,30,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(q.x, q.y); ctx.stroke(); // cable
  if (coda) { // Seer Lens: a crystal obelisk with a floating lens ring
    ctx.fillStyle = dead ? '#2a2236' : '#5c4a86'; ctx.beginPath(); ctx.moveTo(q.x, q.y - 26); ctx.lineTo(q.x + 14, q.y); ctx.lineTo(q.x, q.y + 18); ctx.lineTo(q.x - 14, q.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = dead ? '#3a2e4a' : '#a88ae0'; ctx.beginPath(); ctx.moveTo(q.x, q.y - 26); ctx.lineTo(q.x + 14, q.y); ctx.lineTo(q.x, q.y - 2); ctx.closePath(); ctx.fill();
    if (dead) return;
    ctx.save(); ctx.translate(q.x, q.y - 6); ctx.rotate(q.sweep);
    ctx.strokeStyle = live ? (q.lock > 0 ? '#ff7ac0' : '#e0c8ff') : '#5a4a6a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(10, 0, 7, 16, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = live ? (q.lock > 0 ? 'rgba(255,120,190,.8)' : 'rgba(230,200,255,.7)') : 'rgba(90,70,110,.5)'; ctx.beginPath(); ctx.ellipse(10, 0, 4, 11, 0, 0, TAU); ctx.fill();
    ctx.restore();
  } else { // Watch Pylon: a lattice mast with a lamp head that sweeps
    ctx.fillStyle = dead ? '#2a2826' : '#565a5e'; ctx.fillRect(q.x - 16, q.y - 16, 32, 32); ctx.strokeStyle = '#1c1e20'; ctx.lineWidth = 2; ctx.strokeRect(q.x - 16, q.y - 16, 32, 32);
    ctx.strokeStyle = dead ? '#1e1c1a' : '#2c3034'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(q.x - 16, q.y - 16); ctx.lineTo(q.x + 16, q.y + 16); ctx.moveTo(q.x + 16, q.y - 16); ctx.lineTo(q.x - 16, q.y + 16); ctx.stroke();
    if (dead) { ctx.strokeStyle = '#1a1816'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + Math.cos(q.ang) * 40, q.y + Math.sin(q.ang) * 40); ctx.stroke(); return; }
    ctx.save(); ctx.translate(q.x, q.y - 4); ctx.rotate(q.sweep);
    ctx.fillStyle = '#3c4248'; ctx.fillRect(-10, -9, 20, 18); ctx.strokeStyle = '#141618'; ctx.lineWidth = 1.5; ctx.strokeRect(-10, -9, 20, 18);
    ctx.fillStyle = live ? (q.lock > 0 ? '#ff5a3a' : '#fff0b0') : '#3a3a3a'; ctx.fillRect(8, -7, 5, 14);
    ctx.restore();
    ctx.fillStyle = live && Math.sin(t * 6 + q.ph) > 0 ? '#ff3b2e' : '#4a1612'; ctx.beginPath(); ctx.arc(q.x - 12, q.y - 12, 2.5, 0, TAU); ctx.fill();
  }
  if (live && q.meter > 0.02) { // the spotting meter: an eye that fills
    const f = clamp(q.meter, 0, 1), y = q.y - 40;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.ellipse(q.x, y, 15, 8, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.ellipse(q.x, y, 15, 8, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = f > 0.7 ? '#ff4a3a' : '#ffd84a'; ctx.fillRect(q.x - 15, y - 8, 30 * f, 16); ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(q.x, y, 15, 8, 0, 0, TAU); ctx.stroke();
  }
}
function drawFort(q, dd) {
  const t = G.t, fac = q.fac, R = q.R;
  // the trampled yard
  ctx.fillStyle = fac === 'bugs' ? 'rgba(70,40,50,.28)' : fac === 'coda' ? 'rgba(80,60,120,.22)' : 'rgba(40,40,44,.3)';
  ctx.fillRect(q.x - R, q.y - R, R * 2, R * 2);
  if (fac === 'tithe') { ctx.strokeStyle = 'rgba(20,20,20,.25)'; ctx.lineWidth = 1; for (let k = -R + 30; k < R; k += 30) { ctx.beginPath(); ctx.moveTo(q.x + k, q.y - R); ctx.lineTo(q.x + k, q.y + R); ctx.moveTo(q.x - R, q.y + k); ctx.lineTo(q.x + R, q.y + k); ctx.stroke(); } }
  for (const s of q.walls) drawFortWall(s, fac);
  // corner posts with lamps
  const lampCol = fac === 'bugs' ? '#ffb060' : fac === 'coda' ? '#c08cff' : '#ff4a3a';
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = q.x + sx * R, y = q.y + sy * R;
    if (fac === 'coda') { ctx.fillStyle = '#6a52a0'; ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 9, y); ctx.closePath(); ctx.fill(); }
    else if (fac === 'bugs') { ctx.fillStyle = '#5a3a3e'; ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = '#3a3e44'; ctx.fillRect(x - 9, y - 9, 18, 18); ctx.strokeStyle = '#141618'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 9, y - 9, 18, 18); }
    ctx.fillStyle = Math.sin(t * 3 + sx * 2 + sy) > -0.6 ? lampCol : '#3a2018'; ctx.beginPath(); ctx.arc(x, y - (fac === 'coda' ? 6 : 0), 3, 0, TAU); ctx.fill();
  }
  // the supply crate
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(q.x - 16, q.y - 8, 36, 24);
  ctx.fillStyle = '#4c5a3e'; ctx.fillRect(q.x - 18, q.y - 12, 36, 24); ctx.strokeStyle = '#1e2418'; ctx.lineWidth = 2; ctx.strokeRect(q.x - 18, q.y - 12, 36, 24);
  ctx.fillStyle = '#d8b040'; ctx.fillRect(q.x - 18, q.y - 2, 36, 4);
  if (q.open) { ctx.save(); ctx.translate(q.x + 22 * q.openT, q.y - 16 * q.openT); ctx.rotate(0.5 * q.openT); ctx.fillStyle = '#5a6a48'; ctx.fillRect(-18, -12, 36, 10); ctx.restore(); ctx.fillStyle = 'rgba(255,224,138,.35)'; ctx.fillRect(q.x - 14, q.y - 8, 28, 16); }
  else { ctx.fillStyle = '#5a6a48'; ctx.fillRect(q.x - 18, q.y - 12, 36, 9); const pu = 0.5 + 0.5 * Math.sin(t * 4); ctx.strokeStyle = 'rgba(255,224,138,' + (0.25 + 0.35 * pu) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, 30 + pu * 3, 0, TAU); ctx.stroke(); }
  if (dd < 360 * 360 && !G.termPanel) { const [txt, col] = outText(q, dd); outLabel(q, txt, -26, col); }
}
function drawFortWall(s, fac) {
  const dx = s.x1 - s.x0, dy = s.y1 - s.y0, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  ctx.save(); ctx.translate(s.x0, s.y0); ctx.rotate(a);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(2, -4, L, 14);
  if (fac === 'tithe') { // steel barricade plates with hazard stripes
    for (let x = 0; x < L; x += 24) {
      const w = Math.min(22, L - x);
      ctx.fillStyle = '#5a6168'; ctx.fillRect(x, -7, w, 14); ctx.fillStyle = '#8a929a'; ctx.fillRect(x, -7, w, 3);
      ctx.strokeStyle = '#1c2024'; ctx.lineWidth = 1.2; ctx.strokeRect(x, -7, w, 14);
      ctx.fillStyle = '#d0a030'; for (let k = 2; k < w - 3; k += 7) ctx.fillRect(x + k, 2, 3, 4);
    }
  } else if (fac === 'coda') { // glass shards
    for (let x = 4; x < L; x += 16) { const h = 12 + ((x * 7) % 9); ctx.fillStyle = '#5c4a86'; ctx.beginPath(); ctx.moveTo(x - 8, 6); ctx.lineTo(x - 2, -h); ctx.lineTo(x + 8, 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(200,170,255,.6)'; ctx.beginPath(); ctx.moveTo(x - 2, -h); ctx.lineTo(x + 2, 4); ctx.lineTo(x - 5, 4); ctx.closePath(); ctx.fill(); }
  } else { // a resin ridge with spines
    ctx.strokeStyle = '#4a2e34'; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, 0); ctx.stroke();
    ctx.strokeStyle = '#6e4450'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(L, -3); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.fillStyle = '#d8c8b0'; for (let x = 8; x < L; x += 18) { ctx.beginPath(); ctx.moveTo(x - 3, -4); ctx.lineTo(x + 1, -14); ctx.lineTo(x + 3, -4); ctx.closePath(); ctx.fill(); }
  }
  ctx.restore();
}

/* ---------- drawn over the bugs (09-render): shells in flight, flak, the aim warning ---------- */
function drawOutAir(vis) {
  const S = G.world && G.world.outposts; if (!S || !S.length) return;
  const t = G.t;
  for (const s of G.outShells) {
    if (s.t < 0) continue;
    const f = clamp(s.t / s.flight, 0, 1), x = lerp(s.sx, s.tx, f), y = lerp(s.sy, s.ty, f), h = Math.sin(f * Math.PI) * 320 - site25Lift(s, f); // 2.5D: from the vent (07r)
    if (!vis(x, y - h, 40)) continue;
    const sh = 1 - h / 420, gy = y + v25Lift(groundZ(x, y));
    ctx.fillStyle = 'rgba(0,0,0,' + 0.3 * sh + ')'; ctx.beginPath(); ctx.ellipse(x, gy, 7 * sh, 4 * sh, 0, 0, TAU); ctx.fill();
    if (s.bug) { const g = ctx.createRadialGradient(x - 2, y - h - 2, 0.5, x, y - h, 9); g.addColorStop(0, '#fff3c0'); g.addColorStop(0.4, '#ffb21e'); g.addColorStop(1, '#a85a08'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - h, 8.5, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = '#2a2e30'; ctx.beginPath(); ctx.ellipse(x, y - h, 6, 3.5, Math.atan2(s.ty - s.sy, s.tx - s.sx), 0, TAU); ctx.fill(); ctx.fillStyle = '#ff5a3a'; ctx.beginPath(); ctx.arc(x, y - h, 1.8, 0, TAU); ctx.fill(); }
  }
  for (const q of S) { // flak tracers while an AA site fires
    if (q.k !== 'aa' || q.dead || !(q.fireT > 0) || !q.tgt) continue;
    ctx.strokeStyle = q.fac === 'bugs' ? 'rgba(255,190,90,.8)' : 'rgba(255,230,150,.85)'; ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      const ph = (t * 3 + k * 0.25) % 1, a = q.rot + k * Math.PI / 2, ox = q.x + Math.cos(a) * 34, oy = q.y + Math.sin(a) * 30, sh = Math.floor(t * 3 + k * 0.25) * 4 + k, m = site25Pod(q, sh) || tb25Pod(q, sh);
      const tx = q.tgt.x + Math.sin(t * 7 + k) * 160, ty = q.tgt.y - 230 * OUT_HK + Math.cos(t * 5 + k) * 60, sx = m ? m.x : ox, sy = m ? m.y : oy;
      const x0 = lerp(sx, tx, ph), y0 = lerp(sy, ty, ph), x1 = lerp(sx, tx, Math.min(1, ph + 0.12)), y1 = lerp(sy, ty, Math.min(1, ph + 0.12));
      if (vis(x0, y0, 400)) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    }
  }
  for (const f of G.outFlak) {
    if (f.t < 0 || !vis(f.x, f.y - f.h, 80)) continue;
    const k = clamp(f.t / f.max, 0, 1);
    if (f.big) {
      const x = lerp(f.x, f.cx, k), y = lerp(f.y, f.cy, k) - f.h * (1 - k);
      ctx.fillStyle = 'rgba(255,' + (190 - k * 120) + ',80,' + (1 - k * 0.6) + ')'; ctx.beginPath(); ctx.arc(x, y, 9 + (1 - k) * 18, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1e1c1a'; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6); ctx.fillRect(-10, -3, 20, 6); ctx.fillRect(-3, -9, 6, 18); ctx.restore();
    } else {
      const r = 8 + k * 16;
      ctx.fillStyle = 'rgba(40,36,34,' + (0.7 * (1 - k)) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y - f.h, r, 0, TAU); ctx.fill();
      if (k < 0.25) { ctx.fillStyle = 'rgba(255,200,110,' + (1 - k * 4) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y - f.h, r * 0.6, 0, TAU); ctx.fill(); }
    }
  }
  // aiming a jet strike into flak cover: say so before the throw
  const c = G.menu.ready, p = G.player;
  if (outAirKind(c) && !p.dead) {
    const a = aimPoint(throwRange(c)), q = outAAAt(a.x, a.y);
    if (q && q.found) {
      ctx.textAlign = 'center'; ctx.font = '800 14px "Barlow Condensed", sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)';
      const txt = 'FLAK COVER: THE JET WILL BE SHOT DOWN'; ctx.strokeText(txt, a.x, a.y - 36); ctx.fillStyle = Math.sin(t * 10) > 0 ? '#ff5a3a' : '#ffb0a0'; ctx.fillText(txt, a.x, a.y - 36);
    }
  }
}

/* ---------- lights (from objLights): L = light map, E = glow map ---------- */
function outLights(L, E) {
  const S = G.world.outposts; if (!S) return;
  const t = G.t;
  for (const q of S) {
    if (site25Lights(q, L) || tb25Lights(q, L)) continue; // 07r-sites25, 07s-tithe-bases25
    if (q.k === 'fort') {
      const col = q.fac === 'bugs' ? '255,170,90' : q.fac === 'coda' ? '190,140,255' : '255,90,60';
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { L(q.x + sx * q.R, q.y + sy * q.R, 110, col, 0.32); E(q.x + sx * q.R, q.y + sy * q.R, 6, col, 0.8); }
      if (!q.open) { L(q.x, q.y, 90, '255,224,138', 0.3); E(q.x, q.y, 10, '255,224,138', 0.4 + 0.2 * Math.sin(t * 4)); }
      continue;
    }
    if (q.dead) { L(q.x, q.y, 80, '255,120,60', 0.15 + 0.08 * Math.sin(t * 9 + q.ph)); continue; } // smouldering
    if (q.k === 'aa') {
      const col = q.fac === 'bugs' ? '255,170,80' : '255,80,60';
      L(q.x, q.y, 150, col, 0.3 + (q.fireT > 0 ? 0.3 * Math.abs(Math.sin(t * 25)) : 0)); E(q.x, q.y, 10, col, Math.sin(t * 4 + q.ph) > 0 ? 0.9 : 0.3);
    } else if (q.k === 'mortar') {
      const col = q.fac === 'bugs' ? '255,170,40' : '255,200,130';
      L(q.x, q.y, 110, col, 0.2 + q.kick * 0.5); if (q.fac === 'bugs') E(q.x, q.y, 12, col, 0.5 + q.kick * 0.5);
    } else if (q.k === 'watch' && !q.off) {
      const col = q.fac === 'coda' ? (q.lock > 0 ? '255,110,180' : '200,150,255') : q.lock > 0 ? '255,80,60' : '255,236,170';
      for (const d of [120, 260, 400]) L(q.x + Math.cos(q.sweep) * d, q.y + Math.sin(q.sweep) * d, 70 + d * 0.35, col, 0.4 - d / 1600);
      E(q.x + Math.cos(q.sweep) * 10, q.y - 4 + Math.sin(q.sweep) * 10, 8, col, 1);
    }
  }
  for (const s of G.outShells) if (s.t > 0) { const f = clamp(s.t / s.flight, 0, 1); L(s.tx, s.ty, 100, s.bug ? '255,170,40' : '255,60,40', 0.15 + 0.3 * f); }
  for (const c of G.outCharges) E(c.x, c.y, 6, '255,70,40', Math.sin(t * (c.t < 1.5 ? 40 : 14)) > 0 ? 1 : 0.2);
}
