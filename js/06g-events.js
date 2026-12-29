/* ===================== surprise events: the director =====================
   One or two things nobody planned happen during a mission: a pilot comes down, a herd crosses the map, a stray barrage walks past.
   Which one and when is random at every start, so a replay is never the same. The events themselves live in 06g-events2.js.

   For the rest of the game:
     evtBusy()          true while an event is live (pacing should not start anything big on top of it)
     evtForce(id)       start this event now, whatever the director thinks (tests, console); returns it, or null if no place was found
     CAMP_PLAN[n].events   optional ids in order of taste; the director leans on them but may still pick another one
     a mission module may have a hook busy(w): true during its own active defence, so no event starts then and a running one waits

   An event: evtAdd({ id, name, col, icon, fac?, min?, can?(w), pick(e, w), begin(e, w), step(e, dt, w), over?(e, how, w), sheets?: [p25 sheets],
     sub(e), prog?(e), points?(e, out), use?(e, p), kill?(e, a), solid?(e), draw?(e, vis), air?(e, vis), tail?(e, dt) after the end, bullet?, blast?, jam?, marks?(e), mini?(e, c, k, pulse), lights?(e, L, E) }).
   pick() finds free ground at run time and fills e; false = not here, try another event. e.t counts down (the time limit) and calls
   over(e, 'late') at 0. evtEnd('won' | 'lost' | 'late' | 'off') closes it: 'off' = the mission moved on (extraction, the end). Everything an event
   left standing is dropped once nobody can see it. Nothing is saved. */
const EV = { def: {}, w: null, live: null, order: [], slots: 0, done: 0, wait: 0, tick: 0, rest: [], hist: [], hold: false, note: null, reg: false };
const EVT_FIRST = [75, 170], EVT_GAP = [110, 200], EVT_SPARE = 210; // seconds before the first, between two, and that must be left on the mission clock
function evtAdd(d) { EV.def[d.id] = d; }
function evtBusy() { return !!EV.live; }
function evtFits(d, w) { return (!d.fac || d.fac.includes(w.faction || 'bugs')) && Math.max(2, G.level) >= (d.min || 2) && (!d.can || d.can(w)); }

/* ---------- choosing ---------- */
function evtPlan(w) { // the order in which this mission's events are tried: the plan's taste first, never the same as last time if it can be helped
  const like = (planFor(G.level) || {}).events || [], pool = [];
  for (const id in EV.def) if (evtFits(EV.def[id], w)) {
    const i = like.indexOf(id), old = EV.hist.lastIndexOf(id), fresh = old < 0 ? 1 : EV.hist.length - old < 3 ? 0.15 : 0.6;
    pool.push({ id, k: Math.pow(Math.random(), 1 / ((i < 0 ? (like.length ? 0.7 : 2) : Math.max(2, 7 - i)) * fresh)) }); // weighted shuffle
  }
  pool.sort((a, b) => b.k - a.k);
  EV.order = pool.map(q => q.id);
  EV.slots = w.limit || G.elite || G.daily ? 0 : G.level <= 1 || G.diffIdx === 0 ? 1 : Math.random() < 0.6 ? 2 : 1; // short missions have no room for surprises
}
/* an active defence, a boss or a charge: no event starts, and a live one stops its clock and its attackers */
function evtDefence(w) {
  if (G.termPanel || G.charge || coloEngaged() || mxAny('busy', w)) return true;
  if ((w.terminals || []).some(t => t.active && !t.done && t.inside)) return true;
  if (w.gen && w.gen.active && !w.gen.done) return true;
  if (w.sabotage && w.sabotage.active && !w.sabotage.done) return true;
  if (w.camp && w.camp.st === 'on') return true;
  if (w.evac && (w.evac.queue > 0 || (w.evac.cols || []).some(c => c.st === 'run'))) return true;
  if ((w.pois || []).some(q => q.on && !q.done)) return true;
  if (G.alpha && G.alpha.aggro && G.alphaSeen) return true;
  return MX.siege.some(T => !T.dead && G.aliens.some(a => a.siege === T && d2(a.x, a.y, T.x, T.y) < 700 * 700));
}
function evtCalm(w, p) { // a quiet moment out in the open
  if (G.calls.caller || G.breachEv.length || G.machDrops.length || STL.hunt > 2 || carrying() || p.emp) return false;
  if (missionLimit() - G.clock < EVT_SPARE || G.departed || d2(p.x, p.y, w.start.x, w.start.y) < 260 * 260) return false;
  if (w.gen && w.gen.cells >= 3 || G.level <= 1 && !doneCount()) return false; // mission 1: only after the first uplink
  return !w.nests.some(n => !n.dead && d2(p.x, p.y, n.x, n.y) < 520 * 520);
}
function evtTry(id, w) {
  const d = EV.def[id], e = { id, d, x: 0, y: 0, t: 90, tMax: 90, st: '', age: 0, own: [] };
  if (d.pick(e, w) === false) return null;
  EV.live = e; EV.hist.push(id); if (EV.hist.length > 8) EV.hist.shift();
  d.begin(e, w); e.tMax = e.t;
  return e;
}
function evtForce(id) {
  const w = G.world; if (!EV.def[id] || !w || G.state !== 'play') return null;
  if (EV.w !== w) evtStart(w);
  if (EV.live) evtEnd('off');
  return evtTry(id, w);
}

/* ---------- running ---------- */
function evtStart(w) {
  Object.assign(EV, { w, live: null, done: 0, wait: rand(...EVT_FIRST), tick: 0, hold: false, note: null }); EV.rest.length = 0;
  evtIcons(); evtPlan(w);
  if (!EV.reg && typeof pl25Shadows === 'function') { EV.reg = true; pl25Shadows('evDrawWreck', 'evDrawVault', 'evDrawPost'); }
}
function evtUpdate(w, dt, alive) {
  if (EV.w !== w || G.tut || G.arcade || G.range) return;
  if (EV.note && (EV.note.t -= dt) <= 0) EV.note = null;
  for (let i = EV.rest.length - 1; i >= 0; i--) { const q = EV.rest[i]; q.gone += dt; if (q.gone > 6 && !inView(q.x, q.y, 160)) EV.rest.splice(i, 1); }
  const e = EV.live, p = G.player;
  for (const q of EV.rest) if (q.d.tail) q.d.tail(q, dt);
  if (e) {
    if (G.result != null || G.extractT >= 0 || G.shuttle || G.departed) return evtEnd('off');
    EV.tick -= dt; if (EV.tick <= 0) { EV.tick = 0.3; EV.hold = !e.hot && evtDefence(w); } // e.hot = the event is itself the fight
    e.age += dt; if (!EV.hold) e.t -= dt; if (e.hitT > 0) e.hitT -= dt;
    e.alive = alive; e.d.step(e, dt, w);
    if (EV.live === e && e.t <= 0) evtEnd('late');
    return;
  }
  if (G.phase !== 'obj' || !alive || G.intro || G.result != null || EV.done >= EV.slots) return;
  EV.wait -= dt; if (EV.wait > 0) return;
  EV.wait = 2; if (!evtCalm(w, p) || evtDefence(w)) return; // not now: look again in 2 s
  for (const id of EV.order) if (evtTry(id, w)) { EV.order = EV.order.filter(q => q !== id); return; }
}
function evtEnd(how, text) {
  const e = EV.live; if (!e) return;
  EV.live = null; EV.hold = false; EV.done++; EV.wait = rand(...EVT_GAP); EV.last = { id: e.id, how };
  if (e.d.over) e.d.over(e, how, G.world);
  if (text && how !== 'off') msg(text, how === 'won' ? '#7dff8a' : '#ffb27a');
  if (how === 'won') AU.play('sting');
  for (const T of e.own) T.dead = true; // siege targets let go of their attackers
  if (e.d.draw) { e.gone = 0; EV.rest.push(e); }
}

/* ---------- tools for the events ---------- */
/* free, reachable ground lo..hi away from (x, y), out of view, clear of objectives, nests, bases and the pad; null = none */
function evtSpot(lo, hi, o = {}) {
  const w = G.world, p = G.player, x0 = o.x ?? p.x, y0 = o.y ?? p.y, pad = o.pad || 40, S = w.sabotage;
  const keys = [w.tower, w.blackbox, w.gen, w.den, w.clutch, w.post, w.roost, w.heart, w.camp, w.marshal, w.evac, w.evac && w.evac.pad].concat(w.terminals, w.cells || [], S ? S.nodes : [], w.pois || []).filter(Boolean), out = w.outposts || [];
  const own = mxKeep(w);
  for (let k = 0; k < 160; k++) {
    const f = k < 90 ? 1 : 0.7, a = o.ang != null ? o.ang + rand(-1, 1) * (o.arc || 0.5) * (1 + k / 160) : Math.random() * TAU, r = rand(lo, hi), x = x0 + Math.cos(a) * r, y = y0 + Math.sin(a) * r;
    if (arenaIn(w, x, y, 220) || x < 260 || y < 260 || x > w.W - 260 || y > w.H - 260 || !evtOpen(x, y, pad) || (!o.seen && inView(x, y, pad + 40))) continue;
    if (d2(x, y, w.extract.x, w.extract.y) < (560 * f) ** 2 || d2(x, y, w.start.x, w.start.y) < 300 * 300) continue;
    if (w.nests.some(n => !n.dead && d2(x, y, n.x, n.y) < (540 * f) ** 2) || keys.some(q => d2(x, y, q.x, q.y) < (380 * f) ** 2) || out.some(q => d2(x, y, q.x, q.y) < (600 * f) ** 2) || own.some(q => d2(x, y, q[0], q[1]) < (q[2] + 220) ** 2)) continue;
    return { x, y };
  }
  return null;
}
function evtOpen(x, y, r) { // room for something r wide: no rock, cliff, pool or maw, and the soldier can walk there
  const w = G.world;
  return freeSpot(x, y, r) && missionClear(w, x, y, r) && !w.props.some(q => d2(x, y, q.x, q.y) < (r + 55) ** 2) && !w.pools.concat(w.maws).some(q => d2(x, y, q.x, q.y) < (q.r + r) ** 2) && !(w.h25 && !h25Home(x, y, h25Cls(20)));
}
/* n enemies walk in from beyond the edge of the screen toward (x, y). o: types (Swarm names, the Tithe gets its own), dir + arc (bearing they come
   from), aggro (they know where the soldier is), far (closest they may start). Returns the ones that came. */
function evtWave(x, y, n, o = {}) {
  const p = G.player, lanes = [], out = [], types = o.types || ['skitter', 'skitter', 'hunter', 'skitter', 'spitter'];
  for (let r = o.far || 560; r <= 1300 && lanes.length < 3; r += 90) for (let k = 0; k < 22 && lanes.length < 3; k++) {
    const a = o.dir != null ? o.dir + rand(-1, 1) * (o.arc || 0.6) : Math.random() * TAU, lx = x + Math.cos(a) * r, ly = y + Math.sin(a) * r;
    if (!freeSpot(lx, ly, 46) || inView(lx, ly, 80) || d2(lx, ly, p.x, p.y) < 500 * 500 || lanes.some(q => d2(q.x, q.y, lx, ly) < 160 * 160)) continue;
    lanes.push({ x: lx, y: ly });
  }
  for (let i = 0; lanes.length && i < n && G.aliens.length < G.maxAliens * 1.2; i++) {
    const L = lanes[i % lanes.length], a = spawnAlien(types[i % types.length], L.x + rand(-36, 36), L.y + rand(-36, 36), !!o.aggro, true);
    if (!a) break;
    a.emerge = 0; pushOut(a, a.r); if (!o.aggro) a.rally = { x, y }; else { a.lastX = x; a.lastY = y; } out.push(a);
  }
  return out;
}
const evtCount = (a, b = 0.6) => Math.max(2, Math.round((a + lvlScale(G.level) * b) * G.diff.group));
function evtPassive(a) { a.sus = 0; a.inspectT = 0; a.losT = 0.5; a.los = false; } // minds its own business this frame
function evtVanish(list) { for (const a of list) if (a && a.hp > 0 && !a.aggro) { if (!inView(a.x, a.y, 60)) a.hp = 0; else { a.rally = a.patrol = a.siege = null; } } } // out of sight, out of the map (no kill, no corpse)
function evtSpill(x, y, c, r) { // samples on the ground
  const S = G.world.samples, n = c + r;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.6, d = n > 1 ? 26 : 0; let sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d; if (!freeSpot(sx, sy, 8)) { sx = x; sy = y; } S.push({ x: sx, y: sy, rare: i < r, taken: false }); }
}
function evtPay(c, r) { G.carried.c += c; G.carried.r += r || 0; AU.play('pickup'); }
function evtSay(e, line, pay) { EV.note = { e, line, pay, t: 6.5, max: 6.5 }; AU.play('pingmark'); AU.play('alarm'); }
function evtStory(t) { (G.storyQ = G.storyQ || []).push({ t, at: (G.time || 0) + 6.5 }); } // the radio line follows once the plate is read
function evtNear(e, r) { return e.alive && d2(G.player.x, G.player.y, e.x, e.y) < r * r; }
function evtSmoke(x, y, dt, rate, col, z) { // a tall column, only while somebody could see it
  if (d2(x, y, G.player.x, G.player.y) > 1300 * 1300 || Math.random() > dt * rate) return;
  const q = part(x + rand(-7, 7), y + rand(-5, 5) + v25Lift(z || 0), G.wind.x * 1.6 + rand(-8, 8), -rand(45, 85), rand(2.2, 3.6), rand(9, 15), col || 'rgba(44,40,38,.5)', 0.985, 17); q.kind = 3;
}
function evtIcons() {
  if (typeof OBJ_ICON === 'undefined' || OBJ_ICON.evpilot) return;
  Object.assign(OBJ_ICON, {
    evpilot: '<path d="M4 20a20 16 0 0 1 40 0z"/><path d="M8 21l13 14 1-2-10-12zM40 21L27 35l-1-2 10-12z"/><path class="h" d="M24 32a5 5 0 1 1 0 9 5 5 0 0 1 0-9zM16 46c1-5 15-5 16 0z"/>',
    evgun: '<path d="M4 20h28v7H4z"/><path class="h" d="M32 21h13v4H32z"/><path d="M13 27h9l8 17h-5l-7-13-7 13H6z"/><path d="M8 12h12v7H8z"/>',
    evcrate: '<path d="M6 18a18 13 0 0 1 36 0z"/><path d="M9 19h3l8 11h-3zM39 19h-3l-8 11h3z"/><path class="h" d="M14 30h20v14H14z"/><path d="M21 30h6v14h-6z"/>',
    evshell: '<path d="M8 6l5 2 7 14-6 3zM22 4l5 2 6 14-6 3zM36 8l5 2 3 12-6 2z"/><path class="h" d="M3 44l9-12 6 6 8-12 7 10 5-5 7 13z"/>',
    evwind: '<path d="M4 14h26a5 5 0 1 0-5-6h-4a9 9 0 1 1 9 11H4zM4 23h34a7 7 0 1 1-7 8h4a3 3 0 1 0 3-4H4z"/><path class="h" d="M4 32h18a6 6 0 1 1-6 7h4a2 2 0 1 0 2-3H4z"/>',
    evdeal: '<path d="M7 20h34v23H7z"/><path d="M14 20v-6a10 10 0 0 1 20 0v6h-5v-6a5 5 0 0 0-10 0v6z"/><path class="h" d="M24 25a4 4 0 0 1 2 7.500l1 6.500h-6l1-6.500a4 4 0 0 1 2-7.500z"/>',
    evherd: '<path d="M3 30c2-8 14-8 16 0zM29 30c2-8 14-8 16 0zM14 44c2-10 18-10 20 0z"/><path class="h" d="M6 14h28v-6l10 9-10 9v-6H6z"/>',
    evclaw: '<path d="M8 4c6 10 7 24 3 40 8-13 8-29 1-41zM21 3c5 12 5 27 0 43 9-14 9-31 3-43zM35 5c5 11 4 24-2 38 9-12 11-27 6-38z"/>',
    evgiant: '<path d="M10 18c2-9 26-9 28 0l3 12-6 14h-6l3-12H16l3 12h-6L7 30z"/><path class="h" d="M22 10l-4 9 6 3-4 10 10-12-6-3 3-7z"/>',
    evjam: '<path d="M22 24h4l6 20H16z"/><path class="h" d="M24 13a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/><path d="M12 5l3 3a16 16 0 0 0 0 22l-3 3a20 20 0 0 1 0-28zM36 5l-3 3a16 16 0 0 1 0 22l3 3a20 20 0 0 0 0-28z"/>',
  });
}

/* ---------- drawing shared by the events ---------- */
function evLabel(txt, x, y, h, col) { pobLabel(txt, w2sx(x), w2sy(y, V25.on ? groundZ(x, y) + h : 0) - (V25.on ? 8 : h * 0.55 * SCALE + 8), col, 13); } // screen space, over something h tall
function evRing(x, y, r, col, a, f) { // a ground ring; f = share that is filled in
  const gy = y + v25Lift(groundZ(x, y)); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -G.t * 16;
  ctx.beginPath(); ctx.arc(x, gy, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  if (f != null) { ctx.globalAlpha = Math.min(1, a * 2); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, gy, r, -Math.PI / 2, -Math.PI / 2 + clamp(f, 0, 1) * TAU); ctx.stroke(); }
  ctx.restore();
}
function evWreck25(q) { if (!pl25Ok('prop-wreck')) return false; pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 34, 44); pl25Cell('prop-wreck', pl25Yaw(q.ang, 16)); pl25End(); }
function evDrawWreck(q) {
  if (V25.on && pl25Hook(evWreck25, q)) return;
  const im = pob('wreck');
  ctx.fillStyle = 'rgba(20,16,12,.4)'; ctx.beginPath(); ctx.ellipse(q.x - Math.cos(q.ang) * 50, q.y - Math.sin(q.ang) * 50, 70, 30, q.ang, 0, TAU); ctx.fill(); // the furrow it dug
  if (im) pobAng(ctx, im, POBJ.wreck, q.ang, q.x, q.y, 120);
}
function evVault25(q) {
  if (!pl25Ok('prop-vault0', 'prop-vault1')) return false; const P = PL25, i = pl25Yaw(q.ang, 8), a = i / 8 * TAU, op = q.openT || 0;
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 48, 70); if (op < 1) pl25Cell('prop-vault0', i);
  if (op > 0) { const k = P.a; P.a = k * op; pl25Cell('prop-vault1', i); P.a = k; }
  if (!P.shade && Math.sin(a) > -0.1) pl25Lamp(a, MIS25.meta('prop-vault0', 'lamp'), op ? '90,255,138' : Math.sin(G.t * 5) > 0 ? '255,190,70' : '90,60,20', 9, 1); pl25End();
}
function evDrawVault(q) {
  if (V25.on && pl25Hook(evVault25, q)) return;
  const im = pob('vault'), dr = pob('vaultdoor'), op = q.openT || 0; if (!im || !dr) return;
  pobAng(ctx, im, POBJ.vault, q.ang, q.x, q.y, 160);
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang);
  if (op) { const g = ctx.createRadialGradient(44, 0, 2, 44, 0, 18); g.addColorStop(0, 'rgba(255,214,130,.85)'); g.addColorStop(1, 'rgba(80,50,10,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(44, 0, 18, 0, TAU); ctx.fill(); }
  ctx.translate(44 + op * 10, op * 30); ctx.rotate(-q.ang); ctx.drawImage(dr, -20, -20, 40, 40); ctx.restore();
}
function evPost25(q) { if (!pl25Ok('obj-post')) return false; pl25Begin(q.x, q.y); pl25Cell('obj-post', q.done ? 2 : q.f > 0 ? 1 : 0); if (q.done && Math.sin(G.t * 6) > 0) pl25Lamp(0, MIS25.meta('obj-post', 'lamp'), '160,210,255', 9, 1); pl25End(); }
function evDrawPost(q) { if (V25.on && pl25Hook(evPost25, q)) return; paintPost(q); }
function evDrawLifter(E) { // the colonist lifter without its pad
  if (V25.on && P25.on && PL25.ready && pl25Ok('obj-lifter')) { const h = pl25LifterUp(E.lift, 1); V25Q.add(v25Key(E.pad.y + (h > 30 ? 160 : 0)), pl25Lifter, E); return; }
  const im = pob('lifter'), sh = pob('liftersh'), lf = E.lift; if (!im || !sh || lf.st === 'away' || lf.st === 'gone') return;
  const k = lf.st === 'up' ? lf.t : lf.st === 'back' ? Math.max(0, 2.2 - lf.t) : 0, h = k * k * 60, dx = (lf.st === 'back' ? -1 : 1) * k * k * 40, x = E.pad.x - dx * Math.sin(E.ang), y = E.pad.y + dx * Math.cos(E.ang);
  ctx.save(); ctx.globalAlpha = Math.max(0.2, 0.6 - h / 400); pobAng(ctx, sh, POBJ.liftersh, E.ang, x + 6 + h * 0.3, y + 8 + h * 0.2, 100); ctx.restore();
  pobAng(ctx, im, POBJ.lifter, E.ang, x, y - h, 100 * (1 + h / 400));
}
/* the announcement: a slim plate under the compass and the messages, in screen space */
function evtNote() {
  const N = EV.note; if (!N || (typeof MAP !== 'undefined' && keys.Tab)) return;
  const k = Math.min(1, (N.max - N.t) * 5, N.t * 2), W = Math.min(430, VW - 40), x = VW / 2, y = 158 - (1 - k) * 14, col = N.e.d.col;
  ctx.save(); ctx.globalAlpha = k; ctx.textAlign = 'center';
  const g = ctx.createLinearGradient(x - W / 2, 0, x + W / 2, 0); g.addColorStop(0, 'rgba(10,14,20,0)'); g.addColorStop(0.2, 'rgba(10,14,20,.82)'); g.addColorStop(0.8, 'rgba(10,14,20,.82)'); g.addColorStop(1, 'rgba(10,14,20,0)');
  ctx.fillStyle = g; ctx.fillRect(x - W / 2, y, W, 66);
  ctx.fillStyle = col; ctx.globalAlpha = k * (0.65 + 0.35 * Math.sin(G.t * 7)); ctx.fillRect(x - 74, y, 148, 2); ctx.globalAlpha = k;
  ctx.font = '800 21px "Barlow Condensed", sans-serif'; ctx.fillText(N.e.d.name, x, y + 24);
  ctx.fillStyle = '#e8ecf1'; ctx.font = '600 15px "Barlow Condensed", sans-serif'; ctx.fillText(N.line, x, y + 42);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.fillText(N.pay, x, y + 59);
  ctx.restore();
}

/* ---------- the module ---------- */
mxAdd({
  id: 'events', kind: 'core', start: evtStart, update: evtUpdate,
  keep(w) { const e = EV.w === w && EV.live; return e && e.d.solid ? e.d.solid(e) : []; },
  solid(w) { const out = []; if (EV.w !== w) return out; if (EV.live && EV.live.d.solid) out.push(...EV.live.d.solid(EV.live)); for (const q of EV.rest) if (q.d.solid) out.push(...q.d.solid(q)); return out; },
  interact(w, p) { const e = EV.w === w && EV.live; return !!(e && e.d.use && e.d.use(e, p)); },
  kill(w, a) { const e = EV.w === w && EV.live; if (e && e.d.kill && !a.tut) e.d.kill(e, a); },
  cards(w, card) {
    const e = EV.w === w && EV.live; if (!e) return '';
    return card('y opt ev' + (e.t < 15 && !EV.hold ? ' act' : ''), e.d.card || e.d.name, EV.hold ? 'WAITS' : fmtTime(Math.max(0, e.t) + 0.99), e.d.sub(e), e.d.prog ? e.d.prog(e) : null);
  },
  icon(cls) { return EV.live && /\bev\b/.test(cls) ? EV.live.d.icon : null; },
  points(w, out) { const e = EV.w === w && EV.live; if (e && e.d.points) e.d.points(e, out); },
  mini(w, c, k, pulse) { const e = EV.w === w && EV.live; if (e && e.d.mini) e.d.mini(e, c, k, pulse); },
  draw(w, vis) { if (EV.w !== w) return; if (EV.live && EV.live.d.draw) EV.live.d.draw(EV.live, vis); for (const q of EV.rest) q.d.draw(q, vis); },
  air(w, vis) { if (EV.w !== w) return; if (EV.live && EV.live.d.air) EV.live.d.air(EV.live, vis); for (const q of EV.rest) if (q.d.tail && q.d.air) q.d.air(q, vis); },
  bullet(w, b) { const e = EV.w === w && EV.live; return !!(e && e.d.bullet && e.d.bullet(e, b)); },
  blast(w, x, y, r, dmg) { const e = EV.w === w && EV.live; if (e && e.d.blast) e.d.blast(e, x, y, r, dmg); },
  jam(w) { const e = EV.w === w && EV.live; return e && e.d.jam ? e.d.jam(e) : ''; },
  marks(w) { if (EV.w !== w) return; if (EV.live && EV.live.d.marks) EV.live.d.marks(EV.live); evtNote(); },
  lights(w, L, E) { if (EV.w !== w) return; if (EV.live && EV.live.d.lights) EV.live.d.lights(EV.live, L, E); },
  sheets(w, L) { if (!w.limit) for (const id in EV.def) if (evtFits(EV.def[id], w)) L.push(...(EV.def[id].sheets || [])); }, // every event this map can get, so a retry with another order loads nothing new
});
