/* ===================== two more main objectives (added 2026-12-10) =====================
   'evac' (Colonist evacuation): a sealed shelter; open its doors at the console (arrow code, like an uplink), then groups of
   colonists run the marked route to a lifter pad while bugs hunt them. Escort them: they flee from bugs, freeze when scared,
   follow the soldier when he moves close by, and die to bugs, your bullets, blasts and fire. Get evacNeed() of EVAC_TOTAL out;
   the mission fails once too many are lost.
   'demo' (Brood heart): a living hive organ that only the Sunder Charge (objective stratagem, given on these maps only) can
   break. The pod lands, you type its arming code at the pod (you can't move while typing), then SUNDER_T seconds count down to
   a SUNDER_R blast that kills everything inside, you included. Bugs swarm the pod when it lands.
   Hooks: genObjectives / objStart / mainDone / mainCards / mainBrief / mainShort / mainStat / objPoints / objMini /
   drawObjectives / objLights / objInteract / updateObjectives (06b), doneCount (06-mission), updateAliens (preyMove) /
   updateBullets (m2Bullet) / explode (m2Blast) (04-entities), buildActive (bonus list), drawTelegraphs (m2Marks, 09-render),
   ocIcon and the code panel header (10-hud), __g.win (11-main), sounds doors/rescue/yelp/armed/chargetick (01a-audio). */
const EVAC_TOTAL = 20, EVAC_GROUP = 4, EVAC_GAP = 40, EVAC_CALL = 320, EVAC_HOT = 170; // EVAC_HOT: no group comes out with a bug this close to the door; EVAC_CALL: the next group leaves only with the soldier this close to the door
function evacNeed(di) { return EVAC.NEED[clamp(di | 0, 0, 3)]; }
function evacLossMax(di) { return EVAC_TOTAL - evacNeed(di); } // one more loss than this fails the mission
/* the whistle (E beside a group): HOLD, everyone drops flat where they are (your own rounds pass over them, enemy hits do half), or RUN for the pad.
   NEED: how many of the 20 must get out; WALK / FOLLOW / RUN: speeds. FF: what your bullets do to a standing civilian; PREY / WAVE / HP: hunters per civilian, enemies sent at each group [base, per level] and health, by difficulty. The waves
   grow with the level only on Easy and Normal: later sectors press hard enough by themselves (measured with tests/evacsim.mjs) */
const EVAC = { NEED: [10, 15, 16, 17], WALK: 76, FOLLOW: 118, RUN: 138, WHISTLE: 260, RUN_T: 5, FF: 0.35, HOLD: 0.3, PREY: [1, 2, 3, 4], WAVE: [[3, 0.15], [8, 0.1], [13, -0.3], [12, -0.8]], HP: [90, 80, 75, 70], KEEP: 230,
  DROP: [[4, 5], [2, 17], [2, 30], [2, 17]] }; // [first group they come for on the road, how many], by difficulty: a landing beside the road, called out while the group is still near the shelter
const SUNDER_R = 320, SUNDER_T = 10;
const SUNDER = { id: 'sunder', name: 'Sunder Charge', code: 'LULLDRD', cd: 6, delay: 2.0, kind: 'pod', pod: 'sunder', icon: 'sunder', cat: 'bonus', tint: '#ff9a1e', bonus: true, desc: 'Objective stratagem. A heavy bomb pod: type its arming code, then get clear. 10 s later it levels everything nearby.' };
if (!CALLIN_BY_ID.sunder) { CALLINS.push(SUNDER); CALLIN_BY_ID.sunder = SUNDER; }
const COL_SUIT = ['#c86b2a', '#3f8f8a', '#d4a92e', '#7a6fae', '#a24a5a', '#5f8a3a'];
const COL_SKIN = ['#e8c09a', '#c89670', '#9a6a48', '#6e4a32', '#f0d0b0'];

/* glyphs for the briefing tiles, HUD cards and the stratagem bar (ICON and OBJ_ICON live in 10-hud, which loads later) */
function m2Icons() {
  if (typeof ICON !== 'undefined' && !ICON.sunder) ICON.sunder = '<path d="M21 2h6v7h-6z"/><path d="M15 9h18l5 7v20l-5 7H15l-5-7V16z"/><path class="h" d="M10 21h28v5H10zM10 31h28v3H10z"/><path class="h" d="M22 13h4v4h-4z"/>';
  if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.evac) {
    OBJ_ICON.evac = '<path d="M10 4a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM24 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/><path d="M5 15h10l3 12-3 1v16h-4V32H9v12H5zM20 18h8l2 10-2 1v14h-3V32h-2v11h-3z"/><path class="h" d="M31 20h8v-6l8 10-8 10v-6h-8z"/>';
    OBJ_ICON.heart = '<path d="M24 5c6 0 9 4 11 7 5 0 9 4 9 10s-4 9-7 11c0 5-6 10-13 10S11 38 11 33c-4-2-7-6-7-11s4-10 9-10c2-3 5-7 11-7z"/><path class="h" d="M24 13c3 3 3 7 0 10-3 3-3 7 0 10M15 20c3 1 5 3 6 6M33 20c-3 1-5 3-6 6" fill="none" stroke="#f3e6c8" stroke-width="2.5"/>';
  }
}

/* ---------- generation (from genObjectives, with its RNG) ---------- */
function segClear(w, ax, ay, bx, by, pad) { // no rock, acid pool or maw within pad of the segment
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 18));
  for (let i = 0; i <= n; i++) {
    const f = i / n, x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
    if (w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + pad) ** 2) || w.pools.some(q => d2(x, y, q.x, q.y) < (q.r + pad) ** 2) || w.maws.some(m => d2(x, y, m.x, m.y) < (m.r + pad) ** 2)) return false;
  }
  return true;
}
function genEvac(w, slots, rnd, clear, around) {
  slots.sort((a, b) => d2(a.x, a.y, w.W / 2, w.H / 2) - d2(b.x, b.y, w.W / 2, w.H / 2));
  const s = slots[0], ok = (x, y) => clear(x, y, 80) && d2(x, y, w.extract.x, w.extract.y) > 700 * 700 && d2(x, y, w.start.x, w.start.y) > 450 * 450 && !w.nests.some(n => d2(x, y, n.x, n.y) < 520 * 520);
  let pad = null, path = null;
  for (let i = 0; i < 400 && !path; i++) { // a straight route first, then one with a bend
    const a = rnd() * TAU, d = 650 + rnd() * 250, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    if (!ok(x, y)) continue;
    const dx = Math.cos(a), dy = Math.sin(a), door = { x: s.x + dx * 64, y: s.y + dy * 64 };
    if (i < 200) { if (segClear(w, door.x, door.y, x, y, 20)) { pad = { x, y }; path = [door, { x, y }]; } continue; }
    const b = (rnd() < 0.5 ? -1 : 1) * (120 + rnd() * 200), mx = (door.x + x) / 2 - dy * b, my = (door.y + y) / 2 + dx * b;
    if (clear(mx, my, 20) && segClear(w, door.x, door.y, mx, my, 20) && segClear(w, mx, my, x, y, 20)) { pad = { x, y }; path = [door, { x: mx, y: my }, { x, y }]; }
  }
  // An unchecked straight segment can cut through a rock. Search closer clear
  // approaches before falling back to the guaranteed clear shelter reserve.
  for (let d = 600; !path && d >= 140; d -= 20) for (let k = 0; k < 40; k++) {
    const a = k * TAU / 40, dx = Math.cos(a), dy = Math.sin(a);
    const x = s.x + dx * d, y = s.y + dy * d;
    if (!clear(x, y, d > 180 ? 62 : 24) || !segClear(w, s.x, s.y, x, y, 20)) continue;
    pad = { x, y }; path = [{x: s.x + 64 * dx, y: s.y + 64 * dy}, pad]; break;
  }
  if (!path) {
    const dx = s.x < w.W / 2 ? 1 : -1;
    pad = { x: s.x + dx * 140, y: s.y };
    path = [{x: s.x + 64 * dx, y: s.y}, pad];
  }
  const a = Math.atan2(path[1].y - s.y, path[1].x - s.x);
  w.evac = { x: s.x, y: s.y, ang: a, pad, path, con: { x: s.x + Math.cos(a) * 52 - Math.sin(a) * 58, y: s.y + Math.sin(a) * 52 + Math.cos(a) * 58 } };
  w.terminals = [];
}
function genDemo(w, slots, rnd) {
  slots.sort((a, b) => d2(b.x, b.y, w.start.x, w.start.y) - d2(a.x, a.y, w.start.x, w.start.y)); // farthest from the landing zone
  const m = SUNDER_R + 200, inside = q => q.x > m && q.y > m && q.x < w.W - m && q.y < w.H - m, far = q => d2(q.x, q.y, w.extract.x, w.extract.y) > (SUNDER_R + 500) ** 2; // room for the whole blast inside the map
  const s = slots.find(q => far(q) && inside(q)) || slots.find(far) || slots[0];
  w.heart = { x: s.x, y: s.y, r: 46, dead: false, ph: rnd() * TAU };
  w.terminals = [];
}

/* ---------- runtime setup (from objStart) ---------- */
function m2Start(w) {
  m2Icons();
  G.charge = null; G.evacFF = 0; G.preyT = 0;
  const E = w.evac;
  if (E) {
    E.code = ''; for (let k = 0; k < 5; k++) E.code += 'UDLR'[(Math.random() * 4) | 0];
    Object.assign(E, { head: 'SHELTER DOORS', label: '', unlocked: false, open: false, doorT: 0, left: EVAC_TOTAL, hold: false, holdAt: null, runT: 0, whistles: 0, cutG: 0, cut: null, cutSaid: false, waitMsg: false, taught: false, callT: 0, waiting: false, hot: false, queue: 0, spawnT: 0, relT: 0, group: 0,
      saved: 0, dead: 0, need: evacNeed(G.diffIdx), done: false, failed: false, cols: [], half: false, seen: false,
      lift: { st: 'down', t: 0, waitT: 0 } });
  }
  const H = w.heart;
  if (H) {
    H.dead = false; H.seen = false; H.spawnT = 4; H.flash = 0; H.warnT = 0;
    G.bonus.sunder = 1; buildActive();
    if (!G.tut) for (let i = 0; i < 4 + Math.min(4, G.level >> 1); i++) { // the heart keeps a guard
      const a = Math.random() * TAU, d = rand(110, 220), g = spawnAlien(i % 3 ? 'skitter' : alienType(), H.x + Math.cos(a) * d, H.y + Math.sin(a) * d, false, true);
      if (g) { g.guard = H; g.emerge = 0; pushOut(g, g.r); }
    }
  }
}

/* ---------- progress ---------- */
function m2MainDone(w) {
  if (w.main === 'evac') return !!w.evac.done;
  if (w.main === 'demo') return !!w.heart.dead;
  return false;
}
function m2Done3(w) { // progress out of 3 for doneCount
  if (w.main === 'evac') { const E = w.evac; return E.done ? 3 : Math.min(2, Math.floor(3 * (E.saved || 0) / (E.need || 12))); }
  if (w.main === 'demo') return w.heart.dead ? 3 : G.charge ? (G.charge.armed ? 2 : 1) : 0;
  return 0;
}
function m2Win(w) { // debug helper (__g.win)
  if (w.evac) { w.evac.done = true; w.evac.saved = Math.max(w.evac.saved || 0, w.evac.need || 12); }
  if (w.heart) w.heart.dead = true;
  if (w.sabotage) w.sabotage.done = true;
}

/* ---------- interaction ---------- */
function m2Interact(p) {
  const w = G.world, E = w.evac, C = G.charge;
  if (E && !E.open && !E.unlocked && d2(p.x, p.y, E.con.x, E.con.y) < 46 * 46) { G.termPanel = { t: E, input: '', err: 0 }; AU.play('beep', 0); return true; }
  if (C && !C.armed && !C.unlocked && d2(p.x, p.y, C.x, C.y) < 48 * 48) { G.termPanel = { t: C, input: '', err: 0 }; AU.play('beep', 0); return true; }
  return false;
}

/* ---------- colonists ---------- */
const colMax = () => EVAC.HP[clamp(G.diffIdx | 0, 0, 3)];
function newColonist(E) {
  const d = E.path[0], r = Math.random;
  return { x: d.x + rand(-8, 8), y: d.y + rand(-8, 8), vx: 0, vy: 0, r: 7, hp: colMax(), st: 'run', wp: 1, scare: 0, calm: 0, flash: 0, anim: r() * 6, ang: E.ang,
    ox: rand(-26, 26), oy: rand(-26, 26), suit: COL_SUIT[(r() * COL_SUIT.length) | 0], skin: COL_SKIN[(r() * COL_SKIN.length) | 0], hood: r() < 0.5, deadT: 0 };
}
function hurtCol(c, dmg, src) {
  const E = G.world.evac; if (!E || c.st !== 'run' || dmg <= 0) return;
  if (c.down && src !== 'fire') dmg *= EVAC.HOLD;
  c.hp -= dmg; c.flash = 0.1;
  if (src !== 'fire') c.scare = Math.max(c.scare, 0.6);
  if (c.hp > 0) { if (Math.random() < 0.3) AU.play('yelp', 0, c.x, c.y); return; }
  c.st = 'dead'; c.deadT = 0; E.dead++;
  burst(c.x, c.y, 10, '#a02a22', 90, 0.5, 3); decal(c.x, c.y, 12, 'rgba(110,20,16,.5)', 1); AU.play('yelp', 0, c.x, c.y);
  const left = 1 + evacLossMax(G.diffIdx) - E.dead;
  if (E.failed) return;
  if (src === 'ff') { G.evacFF++; msg('Colonist killed by friendly fire' + (E.done ? '' : ' (' + Math.max(0, left) + ' more and we fail)'), '#ffb21e'); if (G.evacFF === 1) storyLine('Varga: "That was a civilian. Check your fire."'); }
  else msg('Colonist lost' + (E.done ? '' : ' (' + Math.max(0, left) + ' more and we fail)'), '#ff8a6a');
  evacCheck(E);
}
function evacSave(c) {
  const E = G.world.evac;
  c.st = 'board'; c.vx = c.vy = 0; E.saved++;
  const k = E.cols.filter(q => q.st === 'board').length - 1, ca = Math.cos(E.ang), sa = Math.sin(E.ang); // stand in rows by the ramp
  c.bx = E.pad.x - ca * (44 + (k >> 2) * 12) + -sa * ((k & 3) - 1.5) * 13; c.by = E.pad.y - sa * (44 + (k >> 2) * 12) + ca * ((k & 3) - 1.5) * 13;
  AU.play('rescue', 0, c.x, c.y);
  if (E.done) { G.carried.c += 1; msg('Extra colonist out (+1 sample)', '#7dff8a'); return; }
  msg('Colonist safe (' + E.saved + '/' + E.need + ')', '#9ad8ff');
  if (!E.half && E.saved >= Math.ceil(E.need / 2)) { E.half = true; if (G.phase === 'obj') grantBonus('napalm2', 2); storyLine('Varga: "Half the quota is up. Keep the bugs off the rest."'); }
  evacCheck(E);
}
function evacCheck(E) {
  if (E.done || E.failed) return;
  if (E.saved >= E.need) {
    E.done = true; msg('Evacuation goal met', '#4fc3ff'); AU.play('done');
    storyLine('Oath Actual: "Lifters away. Command lists those people as citizens again, not losses."');
    if (G.phase === 'obj') grantBonus('nuke', 1);
    checkObjectives();
  } else if (E.dead > evacLossMax(G.diffIdx)) {
    E.failed = true;
    if (G.result == null && !G.tut) { G.result = 'lose'; G.failWhy = 'Too many colonists lost'; G.overT = 3.5; msg('Too many colonists lost. Mission failed', '#ff6b5a'); AU.play('alarm'); }
  }
}
/* bugs within reach of a running colonist may hunt it instead of the soldier (a.prey, moved by preyMove from updateAliens) */
function evacPreyScan(E) {
  const p = G.player, pAlive = !p.dead && p.dropT <= 0;
  for (const c of E.cols) {
    if (c.st !== 'run') continue;
    let n = 0;
    for (const a of G.aliens) if (a.prey === c) n++;
    const most = EVAC.PREY[clamp(G.diffIdx | 0, 0, 3)];
    if (n >= most) continue;
    queryAliens(c.x, c.y, 330);
    for (let i = 0; i < nearN && n < most; i++) {
      const a = G.aliens[NEAR[i]];
      if (a.hp <= 0 || a.prey || a.emerge > 0 || a.tut || a.alpha || a.calling > 0 || a.d.fly || a.d.under || a.type === 'titan' || a.type === 'spewer' || tdHeavy(a) || a.type === 'levy' || (a.state | 0) !== 0) continue;
      const dc = d2(a.x, a.y, c.x, c.y), dp = pAlive ? d2(a.x, a.y, p.x, p.y) : 1e12;
      if (dc > (a.type === 'bailiff' ? 330 : 260) ** 2 || (dp < 280 * 280 && dc > dp * 0.5)) continue;
      a.prey = c; a.preyT = 0; n++;
    }
  }
}
const PREY = { x: 0, y: 0, s: 0 };
function preyMove(a, dt) {
  const c = a.prey;
  if (!c || c.st !== 'run' || a.d.fly || a.under) { a.prey = null; return false; }
  const p = G.player, dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1;
  if (d > 420) { a.prey = null; return false; }
  if (a.siege) a.siege = null;
  if (!p.dead && p.dropT <= 0 && d2(a.x, a.y, p.x, p.y) < 80 * 80) { a.prey = null; a.aggro = true; return false; } // the soldier is in its face: it turns on him
  PREY.x = dx / d; PREY.y = dy / d; PREY.s = a.d.speed * G.diff.speed;
  if (a.type === 'brute' || a.type === 'charger') heavyTurn(a, dx, dy, dt, HEAVY_TURN * 1.5);
  if (a.type === 'bailiff') { // a rifleman stops, aims for 0.7 s (evacAim draws the line: time to step in between or drop him), then fires one burst
    a.ang += angDiff(a.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 8);
    if (a.preyT > 0) {
      PREY.s = 0; const was = a.preyT; a.preyT -= dt;
      for (const at of [0.24, 0.12, 0.001]) if (was > at && a.preyT <= at) { machBolt(a, a.r * 1.5, a.r * 0.3, 560, a.d.dmg, 0.06, BOLT_COL, dx, dy); AU.play('bolt', 0, a.x, a.y); }
      if (a.preyT <= 0) a.atkT = a.d.atk * rand(1, 1.4);
    } else if (d < EVAC.KEEP + 60 && lineOfSight(a.x, a.y, c.x, c.y)) { if (d < EVAC.KEEP) PREY.s = 0; if (a.atkT <= 0) { a.preyT = 0.95; AU.play('spinup', 0, a.x, a.y); } }
    return true;
  }
  if (d < a.r + c.r + 5 && a.atkT <= 0) { a.atkT = a.d.atk; hurtCol(c, a.d.dmg * (a.type === 'spitter' ? 0.6 : 1) * G.diff.dmg, 'bug'); burst(c.x, c.y, 4, '#a02a22', 60, 0.3, 2); } // scaled by difficulty like hits on the soldier (it was Hard damage on every difficulty)
  return true;
}
function evacStep(c, E, dt, p, alive) {
  c.flash = Math.max(0, c.flash - dt); c.calm -= dt;
  for (const f of G.fires) if (d2(f.x, f.y, c.x, c.y) < f.r * f.r) { hurtCol(c, 30 * dt, 'fire'); if (c.st !== 'run') return; }
  for (const g of G.gas) if (d2(g.x, g.y, c.x, c.y) < g.r * g.r) { hurtCol(c, 12 * dt, 'fire'); if (c.st !== 'run') return; }
  if (evacDodge(c, E, dt)) return evacMove(c, E, dt, c.dgx, c.dgy, 170);
  if (E.hold) return evacHold(c, E, dt);
  c.down = false;
  let bug = null, bd = 170 * 170;
  queryAliens(c.x, c.y, 170);
  for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp <= 0 || a.emerge > 0 || a.under || a.tut) continue; const dd = d2(a.x, a.y, c.x, c.y); if (dd < bd) { bd = dd; bug = a; } }
  const last = E.path.length - 1;
  while (c.wp < last && d2(c.x, c.y, E.path[c.wp + 1].x, E.path[c.wp + 1].y) < d2(E.path[c.wp].x, E.path[c.wp].y, E.path[c.wp + 1].x, E.path[c.wp + 1].y)) c.wp++; // already past this bend
  const tg = E.path[c.wp], tx = tg.x - c.x, ty = tg.y - c.y, td = Math.hypot(tx, ty) || 1;
  if (td < 30 && c.wp < last) c.wp++;
  let wx = tx / td, wy = ty / td, spd = E.runT > 0 ? EVAC.RUN : EVAC.WALK;
  if (E.runT > 0) { c.scare = 0; c.calm = 1; }
  // A frightened civilian may leave the clear route or get pulled behind
  // cover. Budget detours with the same local planner as the escort's enemies.
  if (c.goal !== tg) { c.goal = tg; c.best = Infinity; c.stuck = 0; c.nav = null; c.side = c.ox < 0 ? 1 : -1; }
  if (td < c.best - 10) { c.best = td; c.stuck = 0; }
  else if (!bug && c.scare <= 0) c.stuck += dt;
  const recovering = c.stuck > 1.4 || c.reroute > 0;
  if (!bug && (recovering || (G.world.h25 && h25Cut(c, tg.x, tg.y)))) { // 2.5D: or a cliff in the way (04m)
    if (recovering) c.reroute = c.stuck > 1.4 ? 1.6 : c.reroute - dt;
    const next = navWaypoint(c, tg.x, tg.y, dt, spd);
    if (next) {
      const dist = Math.hypot(next.x - c.x, next.y - c.y) || 1;
      wx = (next.x - c.x) / dist; wy = (next.y - c.y) / dist;
    }
  }
  const pv = Math.hypot(p.vx, p.vy), pd = Math.hypot(p.x - c.x, p.y - c.y);
  if (c.scare > 0) { c.scare -= dt; spd = 0; } // frozen: cowering, hands over the head
  else if (bug && E.runT > 0) { const bx = c.x - bug.x, by = c.y - bug.y, bl = Math.hypot(bx, by) || 1; wx += bx / bl * 0.5; wy += by / bl * 0.5; } // told to run: round it, not away from it
  else if (bug) {
    if (c.calm <= 0 && Math.random() < 0.35) { c.scare = rand(1, 1.8); c.calm = 4; spd = 0; if (Math.random() < 0.5) AU.play('yelp', 0, c.x, c.y); }
    else { const bx = c.x - bug.x, by = c.y - bug.y, bl = Math.hypot(bx, by) || 1; wx = bx / bl * 0.8 + wx * 0.45; wy = by / bl * 0.8 + wy * 0.45; spd = 150; c.calm = Math.max(c.calm, 0.6); }
  } else if (E.runT <= 0 && !recovering && alive && pd < 170 && pv > 40 && !p.mech && (p.vx * tx + p.vy * ty) > 0) { // follow the soldier while he moves close by
    const fx = p.x - Math.cos(p.ang) * 40 + c.ox - c.x, fy = p.y - Math.sin(p.ang) * 40 + c.oy - c.y, fl = Math.hypot(fx, fy); // they huddle behind his back, not in front of his gun
    if (fl > 14) { wx = fx / fl; wy = fy / fl; spd = Math.min(EVAC.FOLLOW, 60 + fl * 1.6); } else spd = 0;
  }
  if (!recovering && alive && !p.mech && !p.car) { // never stand in the soldier's line of fire: step out of it, even when cowering
    const ax = Math.cos(p.ang), ay = Math.sin(p.ang), rx = c.x - p.x, ry = c.y - p.y, along = rx * ax + ry * ay, perp = ry * ax - rx * ay;
    if (along > -6 && along < 320 && Math.abs(perp) < 26) { const sd = perp >= 0 ? 1 : -1; wx = -ay * sd * 1.6 + wx * 0.3; wy = ax * sd * 1.6 + wy * 0.3; spd = Math.max(spd, 150); c.scare = Math.min(c.scare, 0); }
  }
  for (const f of G.fires) { const q = d2(f.x, f.y, c.x, c.y), R = f.r + 26; if (q < R * R) { const l = Math.sqrt(q) || 1; wx += (c.x - f.x) / l * 1.6; wy += (c.y - f.y) / l * 1.6; } } // round the flames, not through them
  evacMove(c, E, dt, wx, wy, spd);
}
function evacMove(c, E, dt, wx, wy, spd) {
  const wl = Math.hypot(wx, wy) || 1, k = 1 - Math.exp(-dt * 8);
  c.vx = lerp(c.vx, wx / wl * spd, k); c.vy = lerp(c.vy, wy / wl * spd, k);
  for (const o of E.cols) if (o !== c && o.st === 'run') { const sx = c.x - o.x, sy = c.y - o.y, dd = sx * sx + sy * sy; if (dd < 196 && dd > 0.01) { const dl = Math.sqrt(dd); c.x += sx / dl * (14 - dl) * 0.5; c.y += sy / dl * (14 - dl) * 0.5; } }
  c.x += c.vx * dt; c.y += c.vy * dt;
  pushOut(c, c.r); c.x = clamp(c.x, 20, G.world.W - 20); c.y = clamp(c.y, 20, G.world.H - 20);
  const sp = Math.hypot(c.vx, c.vy); c.anim += dt * sp * 0.09; if (sp > 15) c.ang = Math.atan2(c.vy, c.vx);
  if (d2(c.x, c.y, E.pad.x, E.pad.y) < 58 * 58) evacSave(c);
}
/* civilians can see a marked impact too: they get out of the ring (meteors, your strikes, Levy rockets, fire whirls) */
function evacDodge(c, E, dt) {
  c.dodgeT = (c.dodgeT || 0) - dt;
  if (c.dodgeT > 0) return c.dodging;
  c.dodgeT = 0.12 + Math.random() * 0.08; c.dodging = false;
  let best = 1, m = null;
  const see = (x, y, R) => { const k = Math.hypot(c.x - x, c.y - y) / R; if (k < best) { best = k; m = { x, y }; } };
  for (const s of G.strikes) if (s.t < 1.5 && s.r < 200) see(s.x, s.y, s.r + 22);
  for (const r of G.machRockets) see(r.tx, r.ty, 80);
  if (typeof TERR !== 'undefined') for (const wh of TERR.whirls) see(wh.x, wh.y, (wh.r || 40) + 60);
  if (!m) return false;
  const l = Math.hypot(c.x - m.x, c.y - m.y) || 1; c.dgx = (c.x - m.x) / l; c.dgy = (c.y - m.y) / l; c.down = false;
  return c.dodging = true;
}
function evacHold(c, E, dt) { // flat on the ground in a tight ring round the spot they stopped at
  if (!c.slot || c.slot.at !== E.holdAt) {
    const L = E.cols.filter(q => q.st === 'run'), i = L.indexOf(c), a = i / Math.max(1, L.length) * TAU + 0.6, r = L.length > 5 ? 26 : 18;
    c.slot = Object.assign(missionSpot(G.world, E.holdAt.x + Math.cos(a) * r, E.holdAt.y + Math.sin(a) * r, 9), { at: E.holdAt });
  }
  const dx = c.slot.x - c.x, dy = c.slot.y - c.y, d = Math.hypot(dx, dy);
  c.down = d < 60; c.scare = c.down ? 0.25 : 0; c.best = Infinity; c.stuck = 0;
  evacMove(c, E, dt, dx, dy, d > 6 ? Math.min(165, 60 + d * 2) : 0);
}
function evacRoad(E, f) { // the point a share f of the way along the road, and its direction
  let L = 0; const P = E.path; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
  let s = L * f;
  for (let i = 1; ; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    if (s <= l || i === P.length - 1) { const k = Math.min(1, s / l); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l }; }
    s -= l;
  }
}
function evacWave() { const q = EVAC.WAVE[clamp(G.diffIdx | 0, 0, 3)]; return Math.max(2, q[0] + q[1] * lvlScale(G.level)) * Math.max(0.6, hiveFactor()); }
/* the group the whistle reaches: civilians on the road near the soldier */
function evacGroup() {
  const E = G.world.evac, p = G.player; if (!E || !E.open || E.failed || p.dead || p.dropT > 0) return null;
  let x = 0, y = 0, n = 0;
  for (const c of E.cols) if (c.st === 'run' && d2(c.x, c.y, p.x, p.y) < 420 * 420) { x += c.x; y += c.y; n++; }
  return n && d2(x / n, y / n, p.x, p.y) < EVAC.WHISTLE ** 2 ? { x: x / n, y: y / n, n } : null;
}
function evacWhistle() { // from interact() when nothing else is in reach
  const E = G.world.evac, g = evacGroup(); if (!g) return false;
  E.whistles++;
  if (!E.hold) { E.hold = true; E.runT = 0; E.holdAt = missionSpot(G.world, g.x, g.y, 24); msg('Group down: heads low until you call', '#9ad8ff'); AU.play('pingmark', 1); }
  else { E.hold = false; E.runT = EVAC.RUN_T; msg('Group running for the pad', '#7dff8a'); AU.play('pingtag', 0); }
  E.callT = 1.1;
  return true;
}
function evacRound(b) { // an enemy round: civilians standing in the way take it (from the foeBullet hook, 06h)
  const E = G.world.evac; if (!E || !E.cols.length) return false;
  for (const c of E.cols) if (c.st === 'run' && d2(b.x, b.y, c.x, c.y) < (c.r + (c.down ? 0 : 3)) ** 2) { hurtCol(c, b.dmg * G.diff.dmg, b.src ? 'bolt' : 'bug'); burst(c.x, c.y, 4, '#a02a22', 60, 0.3, 2); return true; }
  return false;
}
function solidRing(x, y, r) { // keeps the soldier and the bugs out of a round structure
  const p = G.player;
  if (!p.dead && p.dropT <= 0 && !p.jumpT) { const dd = d2(p.x, p.y, x, y), rr = r + p.r; if (dd < rr * rr) { const d = Math.sqrt(dd) || 1; p.x = x + (p.x - x) / d * rr; p.y = y + (p.y - y) / d * rr; } }
  queryAliens(x, y, r + 40);
  for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp <= 0 || a.d.fly || a.under) continue; const dd = d2(a.x, a.y, x, y), rr = r + a.r; if (dd < rr * rr) { const d = Math.sqrt(dd) || 1; a.x = x + (a.x - x) / d * rr; a.y = y + (a.y - y) / d * rr; } }
}
function updateEvac(dt, alive) {
  const w = G.world, E = w.evac, p = G.player; if (!E || G.tut) return;
  const L = lvlScale(G.level);
  solidRing(E.x, E.y, 46);
  if (!E.seen && alive && d2(p.x, p.y, E.x, E.y) < 700 * 700) { E.seen = true; if (!E.open) msg('Shelter ahead: open it at the console', '#4fc3ff'); }
  if (G.termPanel && G.termPanel.t === E && (!alive || d2(p.x, p.y, E.con.x, E.con.y) > 70 * 70)) G.termPanel = null;
  if (!E.open) {
    if (!E.unlocked) return;
    E.open = true; E.relT = 2.2; AU.play('doors', 0, E.x, E.y); AU.play('alarm');
    msg('Shelter open: guard the colonists to the lifter pad', '#4fc3ff');
    storyLine('Oath Actual: "Shelter reports twenty souls. I intend to report twenty back."');
    const m = E.path[E.path.length > 2 ? 1 : 0]; spawnGroup((m.x + E.pad.x) / 2, (m.y + E.pad.y) / 2, evacWave(), 9);
  }
  E.doorT = Math.min(1, E.doorT + dt / 1.4);
  let out = 0; for (const c of E.cols) if (c.st === 'run') out++;
  E.runT = Math.max(0, E.runT - dt); E.callT = Math.max(0, (E.callT || 0) - dt);
  if (!out) { E.hold = false; E.runT = 0; }
  else if (E.hold && !alive) { E.hold = false; E.runT = EVAC.RUN_T; } // the soldier is down: they make a break for it instead of lying there
  if (out && !E.taught && alive && evacGroup()) { E.taught = true; storyLine('Varga: "They listen to you. ' + usePrompt() + ' beside them: down, and again: run."'); }
  /* from the second or third group on they know the road: a landing beside it, far enough ahead to get the group down and clear it first */
  const cut = EVAC.DROP[clamp(G.diffIdx | 0, 0, 3)];
  if (out && E.group >= cut[0] && E.cutG !== E.group && E.queue === 0 && alive && !E.done && !E.failed) {
    E.cutG = E.group;
    const q = evacRoad(E, 0.66), sd = Math.random() < 0.5 ? -1 : 1, s = missionSpot(w, q.x - q.uy * sd * 120, q.y + q.ux * sd * 120, 40);
    startBreach(s.x, s.y, cut[1]); E.cut = { x: s.x, y: s.y, t: 12 };
    msg('They are landing on the road: get the group down and clear it', '#ffb21e');
    if (!E.cutSaid) { E.cutSaid = true; storyLine('Varga: "They know the road now. People down, guns up."'); }
  }
  if (E.cut && (E.cut.t -= dt) <= 0) E.cut = null;
  E.relT -= dt;
  // groups leave the shelter one after another: when the last group is through (or after EVAC_GAP s), and only once the soldier
  // is back at the door to lead them, so a group never walks out alone while he is dead or fighting across the map
  const door = E.path[0], near = alive && d2(p.x, p.y, door.x, door.y) < EVAC_CALL * EVAC_CALL;
  const ready = !E.failed && E.left > 0 && E.queue === 0 && E.doorT >= 1 && (E.relT <= 0 || (out === 0 && E.relT < EVAC_GAP - 5));
  let hot = false; // and never into a fight: bugs at the door keep it shut
  if (ready) for (const a of G.aliens) if (a.hp > 0 && a.emerge <= 0 && !a.under && !a.tut && !(a.h > 20) && d2(a.x, a.y, door.x, door.y) < EVAC_HOT * EVAC_HOT) { hot = true; break; }
  E.waiting = ready && (hot || !near);
  E.hot = ready && hot;
  if (E.waiting && !E.waitMsg) { E.waitMsg = true; msg(hot ? 'Clear enemies from the shelter door' : 'Next colonists are waiting: come back to the shelter door', '#9ad8ff'); AU.play('beep', 0); }
  if (ready && !hot && near) {
    E.waitMsg = false;
    E.queue = Math.min(EVAC_GROUP, E.left); E.relT = EVAC_GAP; E.group++; E.spawnT = 0;
    msg('Colonists coming out (group ' + E.group + '/' + Math.ceil(EVAC_TOTAL / EVAC_GROUP) + ')', '#9ad8ff');
    spawnGroup(door.x, door.y, evacWave(), 7);
  }
  if (E.queue > 0 && alive) { E.spawnT -= dt; if (E.spawnT <= 0) { E.cols.push(newColonist(E)); E.queue--; E.left--; E.spawnT = 0.5; } }
  G.preyT -= dt; if (G.preyT <= 0) { G.preyT = 0.3; evacPreyScan(E); }
  for (const c of E.cols) if (c.st === 'run') evacStep(c, E, dt, p, alive); else if (c.st === 'dead') c.deadT += dt;
  if (E.cols.length > 40) E.cols = E.cols.filter(c => c.st !== 'dead' || c.deadT < 30);
  // the lifter takes the waiting colonists up in fours, flies off and comes back
  const lf = E.lift; let wait = 0; for (const c of E.cols) if (c.st === 'board') wait++;
  lf.t += dt;
  if (lf.st === 'down') {
    if (wait) { lf.waitT += dt; if (wait >= 4 || lf.waitT > 7 || (out === 0 && E.left === 0 && E.queue === 0)) { lf.st = 'up'; lf.t = 0; lf.waitT = 0; for (const c of E.cols) if (c.st === 'board') c.st = 'gone'; AU.play('heron', 0, E.pad.x, E.pad.y); } }
  } else if (lf.st === 'up' && lf.t > 2.4) { lf.st = E.left + E.queue + out + wait > 0 ? 'away' : 'gone'; lf.t = 0; }
  else if (lf.st === 'away' && lf.t > 3.5) { lf.st = 'back'; lf.t = 0; }
  else if (lf.st === 'back' && lf.t > 2.2) { lf.st = 'down'; lf.t = 0; }
}

/* ---------- the brood heart and the Sunder Charge ---------- */
function sunderTarget(x, y) {
  const H = G.world.heart;
  if (H && !H.dead) { // thrown right onto the heart: the pod slides off its flank, so its arming panel stays in reach (it sat inside the heart's solid ring)
    const dx = x - H.x, dy = y - H.y, dl = Math.hypot(dx, dy), rr = H.r + 26;
    if (dl < rr) { const p = G.player, a = dl > 1 ? Math.atan2(dy, dx) : Math.atan2(p.y - H.y, p.x - H.x); x = H.x + Math.cos(a) * rr; y = H.y + Math.sin(a) * rr; }
  }
  return {x, y, reach: !!H && !H.dead && d2(x, y, H.x, H.y) < (SUNDER_R + H.r * .5) ** 2};
}
function chargeLand(x, y) {
  const L = lvlScale(G.level);
  const target = sunderTarget(x, y); x = target.x; y = target.y;
  let code = ''; for (let k = 0; k < 6; k++) code += 'UDLR'[(Math.random() * 4) | 0];
  const reach = target.reach;
  G.charge = { x, y, code, head: 'ARM SUNDER CHARGE', label: '', unlocked: false, armed: false, t: SUNDER_T, beepT: 0, reach };
  msg(reach ? 'Sunder Charge down: E to arm it' : 'Sunder Charge down, but too far from the brood heart', reach ? '#ffb21e' : '#ff8a6a');
  G.shake = Math.max(G.shake, 8);
  // the swarm feels it land
  spawnGroup(x, y, (4 + L * 1.2) * Math.max(0.6, hiveFactor()), 9);
}
function chargeBlast(C) {
  const w = G.world, H = w.heart, p = G.player;
  G.blastSrc = 'the Sunder Charge'; fx2Kind('b'); explode(C.x, C.y, SUNDER_R, 6000, true); G.blastSrc = null;
  if (!p.dead && p.dropT <= 0 && G.result == null && d2(p.x, p.y, C.x, C.y) < (SUNDER_R + p.r) ** 2) { G.lastHit = 'the Sunder Charge'; killPlayer(); } // nothing inside lives
  G.booms.push({ x: C.x, y: C.y, r: SUNDER_R * 1.7, t: 0, max: 1.4 }, { x: C.x, y: C.y, r: SUNDER_R * 1.1, t: 0, max: 1.0, color: '255,240,220' });
  for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, sp = rand(40, 170); part(C.x, C.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(2, 4), rand(40, 80), 'rgba(60,46,40,.5)', 0.97, 60); }
  addLight(C.x, C.y, 2000, '255,200,150', 1.1, 1.4); AU.play('nuke', 0, C.x, C.y); AU.muffle(1.4);
  G.flash = Math.max(G.flash || 0, 0.7); G.shake = Math.max(G.shake, 28);
  G.charge = null;
  if (H && !H.dead && d2(C.x, C.y, H.x, H.y) < (SUNDER_R + H.r * 0.5) ** 2) heartDown(H);
  else if (H && !H.dead && !G.departed) { G.bonus.sunder = (G.bonus.sunder || 0) + 1; G.cd.sunder = 20; buildActive(); msg('The blast missed the brood heart. Another charge in 20 s', '#ff8a6a'); storyLine('Varga: "Missed the heart. Command is sending another charge. Put it closer."'); }
}
/* an armed charge hums: bugs near it that aren't on top of the soldier walk in to it (a.lure, moved by lureMove from updateAliens), so the blast pays off */
const LURE_R = 560;
function chargeLure(C) {
  const p = G.player, pAlive = !p.dead && p.dropT <= 0;
  queryAliens(C.x, C.y, LURE_R);
  for (let i = 0; i < nearN; i++) {
    const a = G.aliens[NEAR[i]];
    if (a.lure || a.hp <= 0 || a.emerge > 0 || a.tut || a.alpha || a.calling > 0 || a.d.fly || a.d.under || a.type === 'titan' || a.d.mach || a.d.coda || (a.state | 0) !== 0) continue;
    if (d2(a.x, a.y, C.x, C.y) > LURE_R * LURE_R || (pAlive && d2(a.x, a.y, p.x, p.y) < 150 * 150)) continue;
    a.lure = C; a.prey = null;
  }
}
const LURE = { x: 0, y: 0, s: 0 };
function lureMove(a, dt) {
  const C = a.lure, p = G.player;
  if (C !== G.charge || !C.armed) { a.lure = null; return false; }
  if (!p.dead && p.dropT <= 0 && d2(a.x, a.y, p.x, p.y) < 90 * 90) { a.lure = null; a.aggro = true; return false; } // the soldier is in its face: it turns on him
  const dx = C.x - a.x, dy = C.y - a.y, d = Math.hypot(dx, dy) || 1;
  if (d < 26 + a.r) { LURE.x = -dy / d; LURE.y = dx / d; LURE.s = a.d.speed * 0.25; return true; } // circling the pod
  LURE.x = dx / d; LURE.y = dy / d; LURE.s = a.d.speed * G.diff.speed * (a.type === 'brute' || a.type === 'charger' ? 0.8 : 1);
  if (a.type === 'brute' || a.type === 'charger') heavyTurn(a, dx, dy, dt, HEAVY_TURN * 1.5);
  return true;
}
function heartDown(H) {
  const w = G.world; H.dead = true;
  w.samples.push({ x: H.x + 16, y: H.y, rare: true, taken: false }, { x: H.x - 16, y: H.y + 8, rare: false, taken: false }, { x: H.x, y: H.y - 18, rare: false, taken: false });
  for (let i = 0; i < 18; i++) { const q = part(H.x + rand(-20, 20), H.y + rand(-20, 20), rand(-200, 200), rand(-200, 200), rand(0.9, 1.6), rand(3, 5), '#5a1e2a', 0.97); q.kind = 1; q.h = 3; q.vh = rand(200, 420); }
  decal(H.x, H.y, 80, 'rgba(70,16,30,.6)', 1);
  msg('Brood heart destroyed! It dropped samples', '#ffb21e'); AU.play('sting');
  storyLine('Oath Actual: "The heartbeat has stopped. The Chorus missed a bar."');
  if (G.phase === 'obj') grantBonus('nuke', 1);
  checkObjectives();
}
function updateDemo(dt, alive) {
  const w = G.world, H = w.heart, p = G.player; if (!H || G.tut) return;
  for (let i = G.pods.length - 1; i >= 0; i--) { const pod = G.pods[i]; if (pod.kind === 'sunder' && pod.landed) { G.pods.splice(i, 1); chargeLand(pod.x, pod.y); } } // the pod becomes the charge
  if (!H.dead) {
    H.flash = Math.max(0, H.flash - dt);
    solidRing(H.x, H.y, H.r);
    const dd = alive ? d2(p.x, p.y, H.x, H.y) : 1e12;
    if (!H.seen && dd < 800 * 800) { H.seen = true; msg('Brood heart: only a Sunder Charge can break it', '#ffb21e'); storyLine('Oath Actual: "It beats in time with the Chorus. Ordinary ordnance will not stop it."'); }
    if (dd < 700 * 700) { // it births bugs while you are near
      H.spawnT -= dt;
      if (H.spawnT <= 0) {
        H.spawnT = Math.max(5, 10 - lvlScale(G.level) * 0.35) * G.diff.wave;
        for (let k = 0; k < 2 + (Math.random() < 0.5 ? 1 : 0); k++) { const a = Math.random() * TAU, g = spawnAlien(Math.random() < 0.3 ? 'hunter' : 'skitter', H.x + Math.cos(a) * (H.r + 14), H.y + Math.sin(a) * (H.r + 14), false); if (g) { g.guard = H; g.emerge = 0.4; burst(g.x, g.y, 6, '#7a2a3a', 70, 0.4, 3); } }
      }
    }
  }
  const C = G.charge;
  // Losing orbital access before dispatch would leave an impossible objective.
  // A beacon already thrown or a deployed charge is still usable after departure.
  if (G.departed && !H.dead && !C && G.result == null &&
      !G.pods.some(o => o.kind === 'sunder') && !G.beacons.some(b => b.c.id === 'sunder')) {
    G.result = 'lose'; G.failWhy = 'Destroyer departed without a Sunder Charge in the field'; G.overT = 3;
    msg('No Sunder Charge in the field · mission failed', '#ff6b5a'); AU.play('alarm');
  }
  if (!C) return;
  if (G.termPanel && G.termPanel.t === C && (!alive || d2(p.x, p.y, C.x, C.y) > 70 * 70)) G.termPanel = null;
  if (C.unlocked && !C.armed) { C.armed = true; spawnGroup(C.x, C.y, 5 + lvlScale(G.level), 9); C.t = SUNDER_T; AU.play('armed', 0, C.x, C.y); AU.play('siren'); msg('Sunder Charge armed: GET CLEAR! Its hum draws the bugs in', '#ff5a3c'); storyLine('Varga: "Charge is live. Run now, admire it later."'); }
  if (!C.armed) return;
  C.lureT = (C.lureT || 0) - dt;
  if (C.lureT <= 0 && C.t > 1.2) { C.lureT = 0.5; chargeLure(C); }
  C.t -= dt; C.beepT -= dt;
  if (C.beepT <= 0) { C.beepT = C.t > 5 ? 1 : C.t > 2 ? 0.5 : 0.2; AU.play('chargetick', C.t < 3 ? 1 : 0, C.x, C.y); }
  if (C.t <= 0) chargeBlast(C);
}

/* ---------- hooks from bullets, blasts and the mission loop ---------- */
function m2Bullet(b) { // a non-bug bullet at (b.x, b.y): colonists take it (friendly fire), the heart turns it away
  const w = G.world, E = w.evac, H = w.heart;
  if (E && E.cols.length) for (const c of E.cols) if (c.st === 'run' && !c.down && d2(b.x, b.y, c.x, c.y) < (c.r + 2) ** 2) { hurtCol(c, b.dmg * EVAC.FF, 'ff'); return true; }
  if (H && !H.dead && d2(b.x, b.y, H.x, H.y) < H.r * H.r) {
    H.flash = 0.06; if (!b.flame) { sparkHit(b.x, b.y, b.vx, b.vy, 4, 'c'); AU.play('ping', 0, b.x, b.y); }
    H.warnT = (H.warnT || 0) - 1; if (H.warnT <= 0 && b.from === 0) { H.warnT = 40; msg('Bullets bounce off. Call the Sunder Charge', '#ffb21e'); }
    return true;
  }
  return false;
}
function m2Blast(x, y, r, dmg) {
  const E = G.world.evac; if (!E || !E.cols.length) return;
  const src = G.blastSrc && !G.blastSrc.startsWith('your') && !G.blastSrc.startsWith('the Sunder') ? 'hazard' : 'ff';
  for (const c of E.cols) {
    if (c.st !== 'run') continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < r + c.r) hurtCol(c, dmg * (1 - 0.5 * d / (r + c.r)), src);
    else if (d < r + 160) { c.scare = Math.max(c.scare, 1.2); c.calm = 3; }
  }
}
function updateMissions2(dt, alive) { updateEvac(dt, alive); updateDemo(dt, alive); }

/* ---------- HUD and briefing text ---------- */
function m2Cards(card, pips) {
  const w = G.world;
  if (w.main === 'evac') {
    const E = w.evac, out = E.cols.filter(c => c.st === 'run').length, lost = evacLossMax(G.diffIdx); let hunt = 0; for (const a of G.aliens) if (a.hp > 0 && a.prey && a.prey.st === 'run') hunt++;
    const status = E.failed ? 'QUOTA LOST' : E.done ? 'QUOTA MET' : !E.open ? 'Open shelter · E at console' :
      E.hot ? 'Clear shelter entrance' : E.waiting ? 'Return to shelter door' :
      E.hold ? 'Down · ' + usePrompt() + ' to run' : E.runT > 0 ? 'Running for the pad' : E.queue ? 'Group ' + E.group + ' departing' : out ? (evacGroup() ? usePrompt() + ' to hold' : out + ' en route') : E.left ? 'Next group preparing' : 'All groups released';
    let h = card('b' + (E.done ? ' ok' : ''), 'EVACUATE COLONISTS', E.saved + '/' + E.need,
      status, E.done ? null : E.saved / E.need);
    if (E.open && !E.done && !E.failed) h += card('b sub' + (hunt ? ' act' : ''), 'LOST ' + E.dead + '/' + lost, hunt ? hunt + (hunt === 1 ? ' enemy' : ' enemies') + ' on them' : 'Group ' + E.group + '/5',
      E.dead === lost ? 'Next loss fails the mission' : (lost + 1 - E.dead) + ' losses to failure');
    return h;
  }
  if (w.main === 'demo') {
    const H = w.heart, C = G.charge;
    if (H.dead) return card('o ok', 'BREAK THE BROOD HEART', '✔');
    let h = card('o', 'BREAK THE BROOD HEART', '', C ? (C.armed ? 'Clear the striped ring' : C.reach ? 'Arm the charge · E' : 'Miss · E to arm and retry') : 'Call the Sunder Charge · <span class="code">' + arrowsHtml(SUNDER.code) + '</span>');
    if (C && C.armed) {
      const safe = Math.hypot(G.player.x - C.x, G.player.y - C.y) - SUNDER_R - G.player.r;
      h += card('o sub act', 'SUNDER CHARGE', Math.ceil(Math.max(0, C.t)) + ' s', safe >= 0 ? 'Outside blast radius' : 'Run ' + Math.ceil(-safe / 10) + ' m farther out', C.t / SUNDER_T);
    } else if (C && G.termPanel && G.termPanel.t === C) h += card('o sub act', 'ARMING', G.termPanel.input.length + '/' + C.code.length, C.reach ? 'Heart in range' : 'Too far · retries in 20 s', G.termPanel.input.length / C.code.length);
    return h;
  }
  return '';
}
function m2Short() {
  const w = G.world;
  if (w.main === 'evac') return 'COLONISTS ' + w.evac.saved + '/' + w.evac.need;
  if (w.main === 'demo') return 'BROOD HEART ' + (w.heart.dead ? '✓' : 'ALIVE');
  return '';
}
function m2Stat() {
  const w = G.world;
  if (w.main === 'evac') return ['Colonists', w.evac.saved + '/' + w.evac.need];
  if (w.main === 'demo') return ['Brood heart', w.heart.dead ? 'DOWN' : 'ALIVE'];
  return null;
}
function m2Brief(objRow) {
  const w = G.world; m2Icons();
  if (w.main === 'evac') { const n = evacNeed(SAVE.difficulty); return objRow('b', 'evac', 'Evacuate ' + n + ' colonists', 'Open shelter · Escort 4 at a time · Friendly fire · Max losses ' + (EVAC_TOTAL - n)); }
  if (w.main === 'demo') return objRow('o', 'heart', 'Brood heart', 'Call and arm a Sunder Charge at the heart · Clear the blast in 10 s');
  return '';
}
function m2Points(out) {
  const w = G.world, E = w.evac, H = w.heart, C = G.charge;
  if (E && !E.failed) {
    const busy = E.left + E.queue > 0 || E.cols.some(c => c.st === 'run');
    if (G.phase === 'obj' && !E.open) out.push([E.con.x, E.con.y, '#4fc3ff', 'SHELTER', 2, 'shelter']);
    if (E.open && busy) out.push([E.pad.x, E.pad.y, '#9ad8ff', 'LIFTER PAD', G.phase === 'obj' ? 2 : 1, 'evacpad']);
    if (E.cut) out.push([E.cut.x, E.cut.y, '#ff7a4a', 'ENEMY ON THE ROAD', 2, 'evaccut']);
    if (E.waiting) out.push([E.path[0].x, E.path[0].y, '#ffd23c', 'COLONISTS WAITING', 2, 'shelter']);
  }
  if (H && !H.dead && G.phase === 'obj') out.push([H.x, H.y, '#ff7a4a', 'BROOD HEART', 2, 'heart']);
  if (C) out.push([C.x, C.y, '#ff4a2a', C.armed ? 'CHARGE ' + Math.ceil(C.t) : 'SUNDER CHARGE', 2, 'charge']);
}
function m2Mini(c, k, pulse) { // colonists as small white dots on the minimap
  const E = G.world.evac;
  c.fillStyle = '#f2f0e0';
  if (E) for (const q of E.cols) if (q.st === 'run') c.fillRect(q.x * k - 1.2, q.y * k - 1.2, 2.4, 2.4);
  if (E && E.open && !E.failed) { c.strokeStyle = 'rgba(154,216,255,.45)'; c.lineWidth = 1; c.setLineDash([2, 2]); c.beginPath(); E.path.forEach((q, i) => i ? c.lineTo(q.x * k, q.y * k) : c.moveTo(q.x * k, q.y * k)); c.stroke(); c.setLineDash([]); }
  const C = G.charge; if (C && C.armed) { c.strokeStyle = 'rgba(255,60,30,' + (0.5 + 0.4 * pulse) + ')'; c.lineWidth = 1.2; c.beginPath(); c.arc(C.x * k, C.y * k, SUNDER_R * k, 0, TAU); c.stroke(); }
}

/* ---------- drawing (world space, from drawObjectives) ---------- */
function drawMissions2(vis) {
  const w = G.world, E = w.evac, H = w.heart;
  if (E) {
    if (E.open || G.phase === 'obj') drawEvacRoute(E);
    if (vis(E.pad.x, E.pad.y, 140)) drawLiftPad(E);
    if (vis(E.x, E.y, 120)) v25Put(drawShelter, E);
    if (V25.on && vis(E.con.x, E.con.y, 60)) v25Put(drawConsole25, E.con); // 07p-mission25
    for (const c of E.cols) if (c.st !== 'gone' && vis(c.x, c.y, 20)) v25Put(drawColonist, c);
  }
  if (H && vis(H.x, H.y, 120)) v25Put(drawHeart, H);
  const C = G.charge; if (C && vis(C.x, C.y, 60)) v25Put(drawCharge, C);
}
function drawEvacRoute(E) { // painted chevrons along the evac route
  const t = G.t;
  ctx.fillStyle = 'rgba(255,214,90,.5)';
  for (let i = 0; i < E.path.length - 1; i++) {
    const a = E.path[i], b = E.path[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
    for (let s = ((t * 30) % 46) + 10; s < l - 40; s += 46) {
      const x = a.x + ux * s, y = a.y + uy * s;
      ctx.beginPath(); ctx.moveTo(x + ux * 7, y + uy * 7); ctx.lineTo(x - ux * 5 - uy * 7, y - uy * 5 + ux * 7); ctx.lineTo(x - ux * 2, y - uy * 2); ctx.lineTo(x - ux * 5 + uy * 7, y - uy * 5 - ux * 7); ctx.closePath(); ctx.fill();
    }
  }
}
function drawShelter(E) {
  if (V25.on && pl25Hook(pl25Shelter, E)) return; // 2.5D (07p-mission25)
  if (paintShelter(E)) return;
  const t = G.t, p = G.player;
  ctx.save(); ctx.translate(E.x, E.y); ctx.rotate(E.ang);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(8, 10, 62, 50, 0, 0, TAU); ctx.fill();
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, sx = Math.cos(a) * 56, sy = Math.sin(a) * 46; if (Math.cos(a) > 0.8) continue; ctx.fillStyle = k % 2 ? '#7a6a4a' : '#8a7a56'; ctx.beginPath(); ctx.ellipse(sx, sy, 11, 7, a + Math.PI / 2, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(40,30,16,.6)'; ctx.lineWidth = 1; ctx.stroke(); } // sandbags
  const g = ctx.createLinearGradient(-40, -40, 40, 40); g.addColorStop(0, '#9a9a92'); g.addColorStop(1, '#5a5a56');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-46, -38, 92, 76, 14); ctx.fill();
  ctx.strokeStyle = '#2e2e2a'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#6c6c66'; ctx.beginPath(); ctx.roundRect(-34, -26, 56, 52, 10); ctx.fill(); // roof slab
  ctx.strokeStyle = 'rgba(30,30,28,.5)'; ctx.lineWidth = 1; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(-30, k * 14); ctx.lineTo(18, k * 14); ctx.stroke(); }
  ctx.fillStyle = '#3a3c3e'; ctx.beginPath(); ctx.arc(-14, -4, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#585a5c'; ctx.fillRect(-18, -5, 8, 2); // air vent
  ctx.strokeStyle = '#2a2a28'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-28, 18); ctx.lineTo(-38, 30); ctx.stroke(); ctx.fillStyle = Math.sin(t * 4) > 0 ? '#ff5a3c' : '#5a2a1e'; ctx.beginPath(); ctx.arc(-38, 30, 2.5, 0, TAU); ctx.fill(); // antenna
  ctx.fillStyle = 'rgba(240,236,220,.75)'; ctx.font = '800 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText('S-7', 0, 8); ctx.restore();
  // the blast doors on the route side, with hazard stripes
  const op = E.doorT || 0;
  ctx.fillStyle = '#16181a'; ctx.fillRect(38, -20, 10, 40);
  for (let k = -20; k < 20; k += 6) { ctx.fillStyle = (k / 6 | 0) % 2 ? '#e0b030' : '#1c1c1c'; ctx.fillRect(46, k, 4, 6); }
  ctx.fillStyle = '#7c7e78'; ctx.fillRect(38, -20, 9, 20 - op * 18); ctx.fillRect(38, 0 + op * 18, 9, 20 - op * 18);
  ctx.strokeStyle = '#2e2e2a'; ctx.lineWidth = 1.5; ctx.strokeRect(38, -20, 9, 40);
  ctx.fillStyle = E.open ? '#5aff8a' : '#ff5a3c'; ctx.beginPath(); ctx.arc(44, -25, 3, 0, TAU); ctx.fill();
  ctx.restore();
  // console
  const c = E.con, near = d2(p.x, p.y, c.x, c.y) < 46 * 46;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(c.x - 7, c.y - 3, 18, 14);
  ctx.fillStyle = '#3a4048'; ctx.fillRect(c.x - 9, c.y - 8, 18, 16); ctx.strokeStyle = '#1a1e22'; ctx.lineWidth = 1.5; ctx.strokeRect(c.x - 9, c.y - 8, 18, 16);
  ctx.fillStyle = E.open ? '#5aff8a' : E.unlocked ? '#9ad8ff' : (Math.sin(t * 5) > 0 ? '#ffd23c' : '#8a6a1a'); ctx.fillRect(c.x - 6, c.y - 5, 12, 6);
  ctx.textAlign = 'center'; ctx.font = '700 12px "Barlow Condensed", sans-serif';
  if (!E.open && !G.termPanel && d2(p.x, p.y, E.x, E.y) < 300 * 300) { ctx.fillStyle = '#ffd23c'; ctx.fillText(near ? usePrompt() + ' OPEN THE SHELTER' : 'SHELTER CONSOLE', c.x, c.y - 16); }
  if (E.open && E.left > 0 && d2(p.x, p.y, E.x, E.y) < 400 * 400) { ctx.fillStyle = '#9ad8ff'; ctx.fillText(E.left + ' INSIDE', E.x, E.y - 52); }
}
function drawLiftPad(E) {
  if (V25.on && pl25Hook(pl25LiftPad, E)) return; // 2.5D (07p-mission25)
  if (paintLiftPad(E)) return;
  const t = G.t, P = E.pad, lf = E.lift;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(P.x + 4, P.y + 5, 62, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4a4c4e'; ctx.beginPath(); ctx.arc(P.x, P.y, 60, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#e0c040'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(P.x, P.y, 50, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(224,192,64,.5)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.arc(P.x, P.y, 34, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, on = ((t * 4) | 0) % 8 === k; ctx.fillStyle = on ? '#fff2a0' : '#7a6a2a'; ctx.beginPath(); ctx.arc(P.x + Math.cos(a) * 57, P.y + Math.sin(a) * 57, 2.6, 0, TAU); ctx.fill(); }
  for (const c of E.cols) if (c.st === 'board') drawColonist(c); // waiting by the ramp
  // the lifter: a stubby shuttle; flies off with each load and comes back
  let h = 0, dx = 0;
  if (lf.st === 'up') { h = lf.t * lf.t * 60; dx = lf.t * lf.t * 40; }
  else if (lf.st === 'away' || lf.st === 'gone') return label();
  else if (lf.st === 'back') { const k = Math.max(0, 2.2 - lf.t); h = k * k * 60; dx = -k * k * 40; }
  const ca = Math.cos(E.ang), sa = Math.sin(E.ang), x = P.x + 8 * ca + dx * -sa, y = P.y + 8 * sa + dx * ca;
  ctx.fillStyle = 'rgba(0,0,0,' + Math.max(0.1, 0.35 - h / 600) + ')'; ctx.beginPath(); ctx.ellipse(x + 6 + h * 0.3, y + 8 + h * 0.2, 40, 24, E.ang, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(x, y - h); ctx.rotate(E.ang); const s = 1 + h / 400; ctx.scale(s, s);
  if (h > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,170,80,.6)'; for (const ey of [-17, 17]) { ctx.beginPath(); ctx.ellipse(20, ey, 9, 6, 0, 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = '#5a6066'; for (const ey of [-17, 17]) { ctx.beginPath(); ctx.roundRect(4, ey - 7, 32, 14, 6); ctx.fill(); } // engine pods
  const g = ctx.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, '#d8dcd6'); g.addColorStop(1, '#8a908a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-36, -10); ctx.lineTo(24, -13); ctx.quadraticCurveTo(40, 0, 24, 13); ctx.lineTo(-36, 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a3e40'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#2e6a8a'; ctx.beginPath(); ctx.moveTo(22, -8); ctx.quadraticCurveTo(34, 0, 22, 8); ctx.closePath(); ctx.fill(); // canopy
  ctx.fillStyle = '#c84a2a'; ctx.fillRect(-12, -12, 6, 24); // a red band
  if (lf.st === 'down') { ctx.fillStyle = '#6a7074'; ctx.fillRect(-48, -7, 13, 14); ctx.strokeStyle = '#2e3234'; ctx.strokeRect(-48, -7, 13, 14); } // the ramp, toward the route
  ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ff4a3a' : '#5aff8a'; ctx.beginPath(); ctx.arc(-34, -10, 1.8, 0, TAU); ctx.arc(-34, 10, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
  label();
  function label() { if (d2(G.player.x, G.player.y, P.x, P.y) < 450 * 450 && E.open) { ctx.fillStyle = '#9ad8ff'; ctx.textAlign = 'center'; ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.fillText('LIFTER PAD', P.x, P.y - 70); } }
}
function drawColonist(c) {
  if (V25.on && pl25Hook(pl25Colonist, c)) return; // 2.5D (07p-mission25)
  if (paintColonist(c)) return;
  const t = G.t;
  if (c.st === 'dead') { // lying where they fell, fading
    const f = clamp(1 - (c.deadT - 20) / 10, 0, 1); if (f <= 0) return;
    ctx.globalAlpha = f; ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.ang + 1.2);
    ctx.fillStyle = c.suit; ctx.beginPath(); ctx.ellipse(0, 0, 8, 4.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(9, 0, 3.4, 0, TAU); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1; return;
  }
  const board = c.st === 'board', x = board ? c.bx : c.x, y = board ? c.by : c.y, cower = c.scare > 0 && !board;
  const sp = board ? 0 : Math.hypot(c.vx, c.vy), sw = Math.sin(c.anim * 3) * Math.min(1, sp / 60), shake = cower ? Math.sin(t * 50) * 0.8 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 3, 7, 4, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(x + shake, y); ctx.rotate(board ? Math.PI + (G.world.evac ? G.world.evac.ang : 0) : c.ang);
  const fl = c.flash > 0;
  if (!cower) { ctx.fillStyle = '#2a2622'; ctx.fillRect(-2 + sw * 5, -4.5, 5, 3); ctx.fillRect(-2 - sw * 5, 1.5, 5, 3); } // feet
  ctx.fillStyle = '#5a4630'; ctx.fillRect(-7.5, -4, 4, 8); // bundle on the back
  ctx.fillStyle = fl ? '#fff' : c.suit; ctx.beginPath(); ctx.ellipse(0, 0, cower ? 5 : 5.5, cower ? 6 : 6.5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,.7)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(235,235,210,.8)'; ctx.fillRect(-1.5, -6, 2, 12); // reflective band
  if (cower) { ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(1.5, -4.5, 2, 0, TAU); ctx.arc(1.5, 4.5, 2, 0, TAU); ctx.fill(); } // hands over the head
  else { ctx.fillStyle = c.suit; ctx.beginPath(); ctx.arc(1 - sw * 3, -6.5, 2, 0, TAU); ctx.arc(1 + sw * 3, 6.5, 2, 0, TAU); ctx.fill(); }
  ctx.fillStyle = fl ? '#fff' : c.skin; ctx.beginPath(); ctx.arc(1.5, 0, 3.6, 0, TAU); ctx.fill();
  ctx.fillStyle = c.hood ? c.suit : '#2a1e14'; ctx.beginPath(); ctx.arc(0.5, 0, 3.7, Math.PI * 0.5, Math.PI * 1.5); ctx.fill(); // hood or hair
  ctx.restore();
  if (!board && c.hp < colMax() * 0.7) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 8, y - 15, 16, 3); ctx.fillStyle = c.hp > colMax() * 0.4 ? '#9ad8ff' : '#ff6a4a'; ctx.fillRect(x - 8, y - 15, 16 * clamp(c.hp / colMax(), 0, 1), 3); }
  if (cower) { ctx.fillStyle = '#fff2a0'; ctx.textAlign = 'center'; ctx.font = '800 12px "Barlow Condensed", sans-serif'; ctx.fillText('!', x, y - 17); }
}
function drawHeart(H) {
  if (V25.on && brood25Hook(brood25Heart, H)) return; // 2.5D (07r-brood25)
  if (paintHeart(H)) return;
  const t = G.t, beat = Math.pow(Math.max(0, Math.sin(t * 3.2 + H.ph)), 6), s = 1 + beat * 0.07, fl = H.flash > 0;
  ctx.drawImage(ART.mound, H.x - 90, H.y - 80, 180, 170);
  if (H.dead) { // a burst, collapsed husk
    ctx.fillStyle = '#2a1018'; ctx.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, r = (k % 2 ? 22 : 36); ctx.lineTo(H.x + Math.cos(a) * r, H.y + Math.sin(a) * r * 0.8); } ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(10,4,6,.8)'; ctx.lineWidth = 2; ctx.stroke(); return;
  }
  ctx.strokeStyle = 'rgba(120,30,50,.75)'; ctx.lineWidth = 4; // roots into the ground
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + H.ph, r1 = H.r * 0.8, r2 = H.r + 34 + (k % 3) * 12; ctx.beginPath(); ctx.moveTo(H.x + Math.cos(a) * r1, H.y + Math.sin(a) * r1); ctx.quadraticCurveTo(H.x + Math.cos(a + 0.3) * (r1 + r2) / 2, H.y + Math.sin(a + 0.3) * (r1 + r2) / 2, H.x + Math.cos(a + 0.15) * r2, H.y + Math.sin(a + 0.15) * r2); ctx.stroke(); }
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(H.x + 10, H.y + 14, H.r * 1.1, H.r * 0.7, 0, 0, TAU); ctx.fill();
  for (let k = 0; k < 5; k++) { // lobes
    const a = k / 5 * TAU + H.ph * 0.5, lx = H.x + Math.cos(a) * H.r * 0.5 * s, ly = H.y + Math.sin(a) * H.r * 0.42 * s, lr = H.r * 0.6 * s;
    const g = ctx.createRadialGradient(lx - lr * 0.4, ly - lr * 0.4, lr * 0.1, lx, ly, lr);
    g.addColorStop(0, fl ? '#fff' : '#b0485a'); g.addColorStop(0.6, fl ? '#ffd0d8' : '#6e2034'); g.addColorStop(1, '#2a0a14');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.85, a, 0, TAU); ctx.fill();
  }
  const g = ctx.createRadialGradient(H.x - 10, H.y - 12, 4, H.x, H.y, H.r * 0.7 * s);
  g.addColorStop(0, fl ? '#fff' : '#d8687a'); g.addColorStop(0.7, fl ? '#ffd8e0' : '#7a2438'); g.addColorStop(1, '#3a0e1c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(H.x, H.y, H.r * 0.7 * s, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,' + (120 + beat * 100 | 0) + ',90,' + (0.45 + beat * 0.5) + ')'; ctx.lineWidth = 2.2; // glowing seams pulse with each beat
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + H.ph * 0.5 + 0.6; ctx.beginPath(); ctx.moveTo(H.x + Math.cos(a) * 6, H.y + Math.sin(a) * 6); ctx.quadraticCurveTo(H.x + Math.cos(a + 0.4) * H.r * 0.5, H.y + Math.sin(a + 0.4) * H.r * 0.5, H.x + Math.cos(a) * H.r * 0.9 * s, H.y + Math.sin(a) * H.r * 0.8 * s); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,200,150,' + (0.5 + beat * 0.5) + ')'; ctx.beginPath(); ctx.arc(H.x - 3, H.y - 4, 6 + beat * 3, 0, TAU); ctx.fill();
  if (d2(G.player.x, G.player.y, H.x, H.y) < 600 * 600) { ctx.fillStyle = '#ff9a6a'; ctx.textAlign = 'center'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.fillText('BROOD HEART', H.x, H.y - H.r - 26); }
}
function drawCharge(C) {
  if (V25.on && pl25Hook(pl25Charge, C)) return; // 2.5D (07p-mission25)
  const t = G.t, p = G.player, blink = C.armed ? Math.sin(t * (C.t < 3 ? 40 : 16)) > 0 : Math.sin(t * 4) > 0;
  if (!paintObj('charge', C.x, C.y, 62, 62)) {
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(C.x + 5, C.y + 7, 26, 18, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2e3236'; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; ctx.lineTo(C.x + Math.cos(a) * 24, C.y + Math.sin(a) * 24); } ctx.closePath(); ctx.fill();
  for (let k = 0; k < 16; k++) { ctx.strokeStyle = k % 2 ? '#e0b030' : '#161616'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(C.x, C.y, 19, k / 16 * TAU, (k + 1) / 16 * TAU); ctx.stroke(); } // hazard band
  const g = ctx.createRadialGradient(C.x - 5, C.y - 5, 2, C.x, C.y, 15); g.addColorStop(0, '#9aa2a8'); g.addColorStop(1, '#3e454a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C.x, C.y, 15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a1c1e'; ctx.fillRect(C.x - 9, C.y + 2, 18, 8); }
  ctx.fillStyle = C.armed ? '#ff4a2a' : '#ffb21e'; ctx.font = '800 9px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(C.armed ? '0:' + String(Math.max(0, Math.ceil(C.t))).padStart(2, '0') : 'SAFE', C.x, C.y + 9);
  ctx.fillStyle = blink ? (C.armed ? '#ff2a1a' : '#ffb21e') : '#3a1a10'; ctx.beginPath(); ctx.arc(C.x, C.y - 5, 4, 0, TAU); ctx.fill();
  if (!C.armed && !G.termPanel && d2(p.x, p.y, C.x, C.y) < 220 * 220) { ctx.fillStyle = '#ffb21e'; ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.fillText(d2(p.x, p.y, C.x, C.y) < 48 * 48 ? usePrompt() + ' ARM THE CHARGE' : 'SUNDER CHARGE', C.x, C.y - 32); }
}
/* screen-space warnings after lighting (from drawTelegraphs): the armed charge's blast zone and countdown, and the throw preview */
function m2Marks() {
  const z = SCALE, sx = x => w2sx(x), sy = (x, y) => w2sy(y, groundZ(x, y)), t = G.t;
  if (G.world.evac) evacMarks();
  const C = G.charge, H = G.world.heart;
  if (C && C.armed) {
    const x = sx(C.x), y = sy(C.x, C.y), R = (SUNDER_R + G.player.r) * z, urg = 1 - C.t / SUNDER_T, pulse = 0.5 + 0.5 * Math.sin(t * (6 + urg * 18));
    ctx.fillStyle = 'rgba(255,40,20,' + (0.06 + 0.08 * pulse * (0.4 + urg)) + ')'; ctx.beginPath(); groundArc(ctx, x, y, R, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(4, 7 * z / 1.4);
    for (let k = 0; k < 48; k++) { ctx.strokeStyle = (k + ((t * 6) | 0)) % 2 ? 'rgba(255,200,40,.85)' : 'rgba(20,10,8,.8)'; ctx.beginPath(); groundArc(ctx, x, y, R, k / 48 * TAU, (k + 1) / 48 * TAU); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,60,30,' + (0.4 + 0.5 * pulse) + ')'; ctx.lineWidth = 2; ctx.beginPath(); groundArc(ctx, x, y, R * (1 - ((t * 0.8) % 1) * 0.9), 0, TAU); ctx.stroke(); // a ring shrinking onto the charge
    const fs = Math.round(Math.max(30, 46 * z / 1.4));
    ctx.textAlign = 'center'; ctx.font = '900 ' + fs + 'px "Barlow Condensed", sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.75)';
    const txt = Math.max(0, C.t).toFixed(1); ctx.strokeText(txt, x, y - 40 * z); ctx.fillStyle = C.t < 3 ? '#ff4a2a' : '#ffd23c'; ctx.fillText(txt, x, y - 40 * z);
    const p = G.player;
    if (!p.dead && d2(p.x, p.y, C.x, C.y) < (SUNDER_R + p.r) ** 2) { ctx.font = '800 ' + Math.round(fs * 0.5) + 'px "Barlow Condensed", sans-serif'; ctx.strokeText('GET CLEAR!', sx(p.x), sy(p.x, p.y) - 40 * z); ctx.fillStyle = '#ff5a3c'; ctx.fillText('GET CLEAR!', sx(p.x), sy(p.x, p.y) - 40 * z); }
  }
  if (CM.ready && CM.ready.id === 'sunder' && H && !H.dead) { // throw preview: does the blast reach the heart from here?
    const a = beaconTarget(CM.ready), ok = !a.reason && sunderTarget(a.x, a.y).reach;
    ctx.strokeStyle = ok ? 'rgba(120,255,140,.8)' : 'rgba(255,170,60,.8)'; ctx.lineWidth = 2; ctx.setLineDash([12, 8]);
    ctx.beginPath(); groundArc(ctx, sx(a.x), sy(a.x, a.y), SUNDER_R * z, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ok ? '#7dff8a' : '#ffb21e'; ctx.textAlign = 'center'; ctx.font = '700 14px "Barlow Condensed", sans-serif'; if (!a.reason) deckLabel(ok ? 'REACHES THE HEART' : 'TOO FAR FROM THE HEART', clamp(sx(a.x), 100, VW - 100), clamp(sy(a.x, a.y) - 52, 72, VH - 40), ok ? '#7dff8a' : '#ffb21e');
  }
}
/* an enemy that has picked a civilian wears a red wedge, pointing at whom it is after: that one first */
function evacHunter(a) {
  if (a.stalk && !stalkerSeen(a)) return;
  const x = w2sx(a.x), y = w2sy(a.y, groundZ(a.x, a.y)) - (a.r * (V25.on ? 3.1 : 1.9) + 8 + Math.sin(G.t * 9) * 1.5) * SCALE, s = 7 * Math.max(1, SCALE * 0.7);
  if (x < 0 || y < 0 || x > VW || y > VH) return;
  ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x, y - s * 0.55); ctx.lineTo(x + s, y - s); ctx.lineTo(x, y + s * 0.8); ctx.closePath();
  ctx.fillStyle = '#ff4a34'; ctx.strokeStyle = 'rgba(10,4,2,.8)'; ctx.lineWidth = 2; ctx.stroke(); ctx.fill();
}
/* over the group: what E does now, HOLD / RUN as you call it, and the aim line of a rifleman who has picked a civilian */
function evacMarks() {
  const E = G.world.evac, g = evacGroup();
  for (const a of G.aliens) {
    if (!a.prey || a.hp <= 0 || a.prey.st !== 'run') continue;
    if (!(a.preyT > 0)) { evacHunter(a); continue; }
    const c = a.prey, x0 = w2sx(a.x), y0 = w2sy(a.y, groundZ(a.x, a.y) + V25.AIM_Z), x1 = w2sx(c.x), y1 = w2sy(c.y, groundZ(c.x, c.y) + (V25.on ? 12 : 0)), k = 1 - a.preyT / 0.95;
    ctx.strokeStyle = 'rgba(255,60,40,' + (0.25 + 0.55 * k) + ')'; ctx.lineWidth = 1 + 1.5 * k; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,90,60,.9)'; ctx.lineWidth = 2; ctx.beginPath(); groundArc(ctx, x1, w2sy(c.y, groundZ(c.x, c.y)), (26 - 12 * k) * SCALE, 0, TAU); ctx.stroke();
  }
  if (!g) return;
  const z = groundZ(g.x, g.y), x = w2sx(g.x), y = w2sy(g.y, z);
  if (E.hold) { ctx.strokeStyle = 'rgba(154,216,255,.55)'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -G.t * 14; ctx.beginPath(); groundArc(ctx, w2sx(E.holdAt.x), w2sy(E.holdAt.y, z), 44 * SCALE, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
  if (E.callT > 0) { // the call itself: one ring out from the soldier
    const p = G.player, k = 1 - E.callT / 1.1; ctx.strokeStyle = (E.hold ? 'rgba(154,216,255,' : 'rgba(125,255,138,') + 0.8 * (1 - k) + ')'; ctx.lineWidth = 3 * (1 - k) + 0.5;
    ctx.beginPath(); groundArc(ctx, w2sx(p.x), w2sy(p.y, groundZ(p.x, p.y)), (20 + 220 * k) * SCALE, 0, TAU); ctx.stroke();
  }
  if (!G.termPanel && !carrying()) deckLabel(E.callT > 0 ? (E.hold ? 'HOLD!' : 'RUN!') : E.runT > 0 ? 'RUNNING' : usePrompt() + (E.hold ? ' RUN' : ' HOLD'), x, y - (V25.on ? 62 : 40) * SCALE, E.hold ? '#7dff8a' : '#9ad8ff');
}
function m2Lights(L, E) {
  const w = G.world, t = G.t, Ev = w.evac, H = w.heart, C = G.charge;
  if (Ev) {
    L(Ev.pad.x, Ev.pad.y, 150, '255,230,170', 0.4); E(Ev.con.x, Ev.con.y - 2 + v25Lift(34), 10, Ev.open ? '90,255,140' : '255,210,80', 0.8);
    L(Ev.x, Ev.y, 120, '200,220,255', 0.25);
    for (const c of Ev.cols) if (c.st === 'run') L(c.x, c.y, 40, '255,240,210', 0.25);
  }
  if (H && !H.dead && !(V25.on && brood25Light('heart', H, L))) { const beat = Math.pow(Math.max(0, Math.sin(t * 3.2 + H.ph)), 6); L(H.x, H.y, 200, '255,90,110', 0.35 + beat * 0.3); E(H.x, H.y, 26, '255,120,120', 0.4 + beat * 0.5); }
  if (C) { const k = C.armed ? (Math.sin(t * 16) > 0 ? 1 : 0.3) : 0.5; L(C.x, C.y, C.armed ? 260 : 120, C.armed ? '255,60,30' : '255,170,60', 0.5 * k); E(C.x, V25.on ? C.y + v25Lift(50) : C.y - 5, 8, C.armed ? '255,50,30' : '255,180,60', k); }
}
