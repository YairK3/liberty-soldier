/* ===================== surprise events: the eight events (the director and its tools are in 06g-events.js) =====================
   pilot     SHOT-DOWN PILOT       both    reach, then hold the ground until the lifter is loaded
   sat       FALLING SATELLITE     both    a race: open the core before the enemy has cut it up
   cargo     STRAY CARGO           both    a free support weapon in the open, and everybody heard it land
   barrage   STRAY BARRAGE         both    get out of the lane, or lead enemies into it
   scent     HUNTED                Swarm   a cloaked pack closes in; strike first or be jumped
   herd      HERD CROSSING         Swarm   let it pass, or hunt it for samples
   giant     WOUNDED TITAN         Swarm   finish it before it is home; it turns on you at the end
   jammer    REPOSSESSION JAMMER   Tithe   no call-ins until the mast is down; then they are all ready */
const EVT_BARRAGE = 'a stray bombardment';
const evtPts = (e, out, x, y, label) => out.push([x, y, e.d.col, label, 2, 'event']);
function evtTarget(e, x, y, r, hp, hurt) { // something the enemy attacks
  const T = { x, y, r, hp, max: hp, dead: false, evt: true, hurt(dmg, a) { if (T.dead) return; T.hp -= dmg; e.hitT = 0.15; if (hurt) hurt(dmg, a); } };
  MX.siege.push(T); e.own.push(T); return T;
}
/* a straight lane past the soldier, clear of nests, objectives and the pad: { x0, y0, ang, len }. off = how far beside him it runs */
function evtLane(len, off, half, pad, score) { // pad: how far its edges keep from objectives
  const p = G.player, w = G.world; let best = null, bs = -1e9;
  for (let k = 0; k < 90; k++) {
    const a = Math.random() * TAU, ca = Math.cos(a), sa = Math.sin(a), o = (Math.random() < 0.5 ? -1 : 1) * rand(off[0], off[1]);
    let lo = null, hi = 0;
    for (let u = -len / 2; u <= len / 2; u += 90) { // the longest piece round the soldier that is clear of everything
      const x = p.x + ca * u - sa * o, y = p.y + sa * u + ca * o, ok = x > 200 && y > 200 && x < w.W - 200 && y < w.H - 200 && !evtTaken(x, y, half + pad);
      if (ok) { if (lo == null) lo = u; hi = u; } else if (u < 0) lo = null; else break;
    }
    if (lo == null || lo > -420 || hi < 420) continue;
    const L = { x0: p.x + ca * lo - sa * o, y0: p.y + sa * lo + ca * o, ang: a, len: hi - lo, half };
    if (inView(L.x0, L.y0, 60)) continue;
    const s = (score ? score(L) : 0) + L.len / len * 3 + Math.random() * 0.5; if (s > bs) { bs = s; best = L; }
  }
  return best;
}
function evtSmooth(L) { let n = 0; const w = G.world; for (const q of w.pools.concat(w.maws, w.rocks)) if (Math.abs(evtSide(L, q.x, q.y)) < L.half + q.r) { const u = evtAlong(L, q.x, q.y); if (u > 0 && u < L.len) n += q.top ? q.r / 60 : 2; } return -n / L.len * 220; } // open ground for a crowd
function evtTaken(x, y, r) { // objective, nest, pad, base or landing zone within r
  const w = G.world, S = w.sabotage; if (d2(x, y, w.extract.x, w.extract.y) < (r + 160) ** 2) return true;
  if (w.nests.some(n => !n.dead && d2(x, y, n.x, n.y) < (r + 130) ** 2) || mxKeep(w).some(q => d2(x, y, q[0], q[1]) < (r + q[2]) ** 2)) return true;
  return [w.tower, w.blackbox, w.gen, w.clutch, w.post, w.roost, w.heart, w.camp, w.evac, w.evac && w.evac.pad].concat(w.terminals, w.cells || [], S ? S.nodes : [], w.pois || [], w.outposts || []).some(q => q && d2(x, y, q.x, q.y) < r * r);
}
const evtAlong = (L, x, y) => (x - L.x0) * Math.cos(L.ang) + (y - L.y0) * Math.sin(L.ang), evtSide = (L, x, y) => (y - L.y0) * Math.cos(L.ang) - (x - L.x0) * Math.sin(L.ang);
function evtArrows(L, from, col, a) { // marching chevrons on the ground, from `from` along the lane
  const ca = Math.cos(L.ang), sa = Math.sin(L.ang), off = (G.t * 60) % 120; ctx.save(); ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let u = Math.max(0, Math.floor(from / 120) * 120) + off; u < L.len; u += 120) {
    const x = L.x0 + ca * u, y = L.y0 + sa * u; if (!inView(x, y, L.half + 60)) continue;
    const gy = y + v25Lift(groundZ(x, y)), k = a * clamp((u - from) / 160, 0, 1) * clamp((L.len - u) / 200, 0, 1);
    ctx.globalAlpha = k; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - ca * 16 - sa * 22, gy - sa * 16 + ca * 22); ctx.lineTo(x, gy); ctx.lineTo(x - ca * 16 + sa * 22, gy - sa * 16 - ca * 22); ctx.stroke();
    ctx.globalAlpha = k * 0.55; ctx.lineWidth = 3; for (const s of [-1, 1]) { const ex = x - sa * L.half * s, ey = gy + ca * L.half * s; ctx.beginPath(); ctx.moveTo(ex - ca * 26, ey - sa * 26); ctx.lineTo(ex + ca * 26, ey + sa * 26); ctx.stroke(); }
  }
  ctx.restore();
}
function evtMiniLane(L, from, c, k, col) { const ca = Math.cos(L.ang), sa = Math.sin(L.ang); c.save(); c.strokeStyle = col; c.globalAlpha = 0.35; c.lineWidth = Math.max(3, L.half * 2 * k); c.beginPath(); c.moveTo((L.x0 + ca * from) * k, (L.y0 + sa * from) * k); c.lineTo((L.x0 + ca * L.len) * k, (L.y0 + sa * L.len) * k); c.stroke(); c.restore(); }
function evtBarBox(wx, wy, h, f, col) { // screen space, over something h tall
  const x = w2sx(wx), y = w2sy(wy, V25.on ? groundZ(wx, wy) + h : 0) - (V25.on ? 0 : h * 0.55 * SCALE); ctx.fillStyle = 'rgba(8,10,14,.72)'; ctx.fillRect(x - 24, y, 48, 6); ctx.fillStyle = col; ctx.fillRect(x - 23, y + 1, 46 * clamp(f, 0, 1), 4); }
function evtFree(e) { // drop the event's own siege targets
  for (const T of e.own) { T.dead = true; const i = MX.siege.indexOf(T); if (i >= 0) MX.siege.splice(i, 1); }
}

/* ---------- a pilot to reach and to hold for ---------- */
const PILOT = { near: 120, wait: 34, hp: 420 };
evtAdd({
  id: 'pilot', name: 'SHOT-DOWN PILOT', card: 'PILOT DOWN', col: '#8fdcff', icon: 'evpilot', min: 2, can: w => w.main !== 'boss', sheets: ['prop-wreck', 'obj-lifter', 'obj-colonist'],
  pick(e) {
    for (let k = 0; k < 12; k++) {
      const s = evtSpot(850, 1700, { pad: 62 }); if (!s) return false;
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + k, x = s.x + Math.cos(a) * 150, y = s.y + Math.sin(a) * 150; if (evtOpen(x, y, 58) && (!G.world.h25 || Math.abs(groundZ(x, y) - groundZ(s.x, s.y)) < 14)) { Object.assign(e, s); e.lz = { x, y, a }; return true; } }
    }
    return false;
  },
  begin(e) {
    e.t = 115; e.st = 'down'; e.ang = e.lz.a + Math.PI; e.wave = 0;
    e.c = { x: e.x + Math.cos(e.lz.a) * 50, y: e.y + Math.sin(e.lz.a) * 50, vx: 0, vy: 0, r: 8, hp: 50, ang: e.lz.a, anim: 0, flash: 0, scare: 1, st: 'run', suit: COL_SUIT[0], skin: COL_SKIN[0], hood: true, deadT: 0 };
    e.E = { pad: { x: e.lz.x, y: e.lz.y }, lift: { st: 'away', t: 0 }, ang: e.lz.a, open: false, cols: [] };
    e.T = evtTarget(e, e.c.x, e.c.y, 12, PILOT.hp, () => { e.c.flash = 0.12; if (Math.random() < 0.3) AU.play('yelp', 0, e.c.x, e.c.y); });
    evtWave(e.x, e.y, 2 + (G.diffIdx > 1 ? 1 : 0), { far: 700 }); // the first ones come sniffing at the smoke
    evtSay(e, 'A pilot is down. Reach the smoke and hold until the lifter is there', 'Pays +1 reinforcement and samples');
    evtStory('Varga: "One of ours just went down near you. They are still talking. Your call."');
  },
  step(e, dt, w) {
    const c = e.c, T = e.T, p = G.player, lf = e.E.lift; c.flash = Math.max(0, c.flash - dt);
    evtSmoke(e.x, e.y, dt, 7); lf.t += dt;
    if (T.hp <= 0) { c.st = 'dead'; e.lost = true; AU.play('yelp', 0, c.x, c.y); return evtEnd('lost', 'The pilot is dead'); }
    if (!e.alive && T.hp < T.last) T.hp += (T.last - T.hp) * 0.7; T.last = T.hp; // while you're in the pod they keep their head down
    c.hp = 50 * T.hp / T.max;
    if (e.st === 'down') {
      if (evtNear(e, PILOT.near)) { e.st = 'hold'; e.hot = true; e.t = PILOT.wait + 12; e.hold = PILOT.wait; c.scare = 0; msg('Pilot found. The lifter is ' + PILOT.wait + ' s out: hold here', '#8fdcff'); AU.play('rescue'); AU.play('alarm'); }
      return;
    }
    const foe = G.aliens.reduce((b, a) => { const d = a.hp > 0 && !a.under && !(a.stalk && !stalkerSeen(a)) ? d2(a.x, a.y, c.x, c.y) : 1e9; return d < b.d ? { a, d } : b; }, { a: null, d: 300 * 300 });
    e.gun = (e.gun || 0) - dt;
    if (foe.a && e.st === 'hold') { c.ang += angDiff(c.ang, Math.atan2(foe.a.y - c.y, foe.a.x - c.x)) * Math.min(1, dt * 9); if (e.gun <= 0 && lineOfSight(c.x, c.y, foe.a.x, foe.a.y)) { e.gun = 0.75; const mx = c.x + Math.cos(c.ang) * 11, my = c.y + Math.sin(c.ang) * 11; AU.play('dog', 0, c.x, c.y); addLight(mx, my, 60, '255,210,130', 0.08, 0.7); part(mx, my, 0, 0, 0.06, 5, '#ffe6a8', 1); G.ally = true; damageAlien(foe.a, 14, Math.cos(c.ang) * 40, Math.sin(c.ang) * 40, false, 1); G.ally = false; } } // a flare pistol's worth of help
    if (e.st === 'hold') {
      e.hold -= dt; e.t = Math.max(e.t, e.hold + 12);
      const at = [PILOT.wait - 2, PILOT.wait - 13, PILOT.wait - 23]; if (e.wave < 3 && e.hold < at[e.wave]) { const L = evtWave(e.x, e.y, evtCount(3 + e.wave, 0.55), { aggro: true }); siegeSend(T, L.filter((a, i) => i % 3 === 0)); e.wave++; }
      if (e.hold <= 2.2 && lf.st === 'away') { lf.st = 'back'; lf.t = 0; AU.play('heron', 0, e.lz.x, e.lz.y); msg('Lifter on the ground!', '#8fdcff'); }
      if (lf.st === 'back' && lf.t >= 2.2) { lf.st = 'down'; lf.t = 0; e.st = 'load'; evtPuff(e.lz.x, e.lz.y); }
    } else if (e.st === 'load') { // the pilot walks over
      const dx = e.lz.x - c.x, dy = e.lz.y - c.y, d = Math.hypot(dx, dy); c.ang = Math.atan2(dy, dx); c.vx = dx / d * 70; c.vy = dy / d * 70; c.x += c.vx * dt; c.y += c.vy * dt; c.anim += 70 * dt * 0.09; T.x = c.x; T.y = c.y;
      if (d < 40) {
        c.st = 'gone'; lf.st = 'up'; lf.t = 0; AU.play('heron', 0, e.lz.x, e.lz.y); e.won = true;
        if (G.lives < G.maxLives) G.lives++; else evtPay(2, 1);
        evtPay(3, 1); evtStory('Pilot: "I owe you a drink, soldier. I owe you several."'); return evtEnd('won', 'Pilot safe: +1 reinforcement, 3 samples, 1 rare');
      }
    }
  },
  over(e, how) { evtFree(e); if (how === 'late') e.c.st = 'dead', e.c.deadT = 0; if (how === 'off' && e.c.st === 'run') e.c.st = 'gone'; },
  tail(e, dt) { const lf = e.E.lift; lf.t += dt; if (lf.st === 'up' && lf.t > 3.2) lf.st = 'gone'; if (lf.st === 'back' || lf.st === 'down') { lf.st = 'up'; lf.t = 0; } if (e.c.st === 'dead') e.c.deadT += dt; e.c.flash = 0; evtSmoke(e.x, e.y, dt, 3); },
  sub: e => e.st === 'down' ? 'Reach the smoke' : e.st === 'hold' ? (evtNear(e, 420) ? 'Lifter in ' + Math.ceil(e.hold) + ' s · hold' : 'Go back to the pilot') : 'Boarding',
  prog: e => e.st === 'down' ? null : e.T.hp / e.T.max,
  points(e, out) { evtPts(e, out, e.x, e.y, 'PILOT'); },
  bot: e => e.st === 'down' || !evtNear(e, 90) ? { x: e.c.x, y: e.c.y, why: 'pilot' } : { x: G.player.x, y: G.player.y, why: 'pilot' },
  solid: e => [[e.x, e.y, 30]],
  draw(e, vis) {
    if (vis(e.x, e.y, 120)) v25Put(evDrawWreck, e);
    if (e.c.st !== 'gone' && vis(e.c.x, e.c.y, 60)) v25Put(drawColonist, e.c);
    if (vis(e.lz.x, e.lz.y, 340)) { if (e.st === 'hold' && EV.live === e) { evRing(e.lz.x, e.lz.y, 52, '#8fdcff', 0.5, 1 - e.hold / PILOT.wait); } if (V25.on || e.E.lift.st === 'down') evDrawLifter(e.E); }
  },
  air(e) { if (!V25.on && e.E.lift.st !== 'down') evDrawLifter(e.E); },
  marks(e) { if (EV.live === e && e.st === 'down' && inView(e.x, e.y, 0)) evLabel('PILOT', e.c.x, e.c.y, 62, '#8fdcff'); },
  lights(e, L, E) { L(e.x, e.y, 110, '255,140,60', 0.45); E(e.x - 8, e.y + v25Lift(16), 20 + Math.random() * 5, '255,130,50', 0.5); },
});
function evtPuff(x, y) { const col = 'rgba(' + hexRgb(G.world.pal.ground) + ',.5)'; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, q = part(x + Math.cos(a) * 40, y + Math.sin(a) * 40, Math.cos(a) * rand(60, 130), Math.sin(a) * rand(60, 130), rand(0.7, 1.2), rand(9, 15), col, 0.94, 18); q.kind = 3; } }

/* ---------- a satellite both sides want ---------- */
evtAdd({
  id: 'sat', name: 'FALLING SATELLITE', card: 'SATELLITE', col: '#ffcf5a', icon: 'evshell', min: 2, sheets: ['prop-vault'],
  pick(e) { const s = evtSpot(750, 1350, { pad: 74 }); if (!s) return false; Object.assign(e, s); },
  begin(e) {
    e.t = 95; e.st = 'fall'; e.fall = 9; e.hot = true; e.ang = Math.random() * TAU; e.openT = 0; e.head = 'SATELLITE CORE'; e.code = mxCode(4 + (G.diffIdx > 1 ? 1 : 0)); e.unlocked = false;
    evtSay(e, isMach() ? 'It lands in 9 s. The Tithe will be there to claim it' : 'It lands in 9 s. The bugs will be drawn to the heat', 'Open the core first: samples, grenades and stims');
    evtStory('Oath Actual: "A survey satellite is coming down. It predates our records. I would like it back."');
  },
  step(e, dt, w) {
    if (e.st === 'fall') {
      e.fall -= dt; if (e.fall < 1.7 && !e.shot) { e.shot = true; G.strikes.push({ x: e.x, y: e.y, r: 100, dmg: 320, t: 1.6, warn: true, meteor: true, src: 'a falling satellite' }); }
      if (e.fall <= 0) {
        e.st = 'open'; e.t = 80; e.T = evtTarget(e, e.x, e.y, 34, (330 + lvlScale(G.level) * 22) * Math.sqrt(G.diff.group), () => { if (Math.random() < 0.25) AU.play('metalhit', 0, e.x, e.y); });
        siegeSend(e.T, evtWave(e.x, e.y, evtCount(4, 0.4), { far: 900 })); e.more = 16; AU.play('siren', 0, e.x, e.y);
      }
      return;
    }
    evtSmoke(e.x - Math.cos(e.ang) * 34, e.y - Math.sin(e.ang) * 34 - 14, dt, 3, 'rgba(70,64,58,.35)', 40);
    const pan = G.termPanel && G.termPanel.t === e; if (pan && (!e.alive || !evtNear(e, 105))) G.termPanel = null;
    if (e.unlocked) { e.won = true; evtSpill(e.x + Math.cos(e.ang) * 66, e.y + Math.sin(e.ang) * 66, 3, 2); const p = G.player; p.nades = maxNades(); p.stims = maxStims(); AU.play('podopen', 0, e.x, e.y); return evtEnd('won', 'Satellite core open: samples, grenades and stims'); }
    if (e.T.hp <= 0) { explode(e.x, e.y, 60, 60, true); return evtEnd('lost', isMach() ? 'The Tithe has repossessed the satellite' : 'The swarm tore the satellite apart'); }
    e.more -= dt; if (e.more <= 0 && e.t > 15) { e.more = 20; siegeSend(e.T, evtWave(e.x, e.y, evtCount(2, 0.35), { far: 700 })); }
  },
  use(e, p) { if (e.st !== 'open' || e.unlocked || !evtNear(e, 86)) return false; return mxPanel(e); },
  over(e, how) { evtFree(e); if (G.termPanel && G.termPanel.t === e) G.termPanel = null; if (how === 'off' && e.st === 'fall') e.never = true; },
  tail(e, dt) { if (e.won) e.openT = Math.min(1, e.openT + dt * 1.6); },
  sub: e => e.st === 'fall' ? 'Impact in ' + Math.ceil(e.fall) + ' s' : evtNear(e, 86) ? usePrompt() + ' type the code' : 'Open it before they do',
  prog: e => e.T ? e.T.hp / e.T.max : 1 - e.fall / 9,
  points(e, out) { evtPts(e, out, e.x, e.y, 'SATELLITE'); },
  bot: e => ({ x: e.x + 58, y: e.y, why: e.st === 'open' ? 'sat' : 'satwait', use: e.st === 'open' }),
  solid: e => e.st === 'open' ? [[e.x, e.y, 38]] : [],
  draw(e, vis) {
    if (e.never || !vis(e.x, e.y, 170)) return;
    if (e.st === 'fall') { evRing(e.x, e.y, 100, '#ff6a4a', 0.7, 1 - e.fall / 9); return; }
    v25Put(evDrawVault, e);
  },
  marks(e) { if (EV.live !== e || !inView(e.x, e.y, 0)) return; if (e.st === 'fall') evLabel('IMPACT', e.x, e.y, 10, '#ff8a6a'); else { evLabel(evtNear(e, 86) && !G.termPanel ? usePrompt() + ' OPEN THE CORE' : 'SATELLITE CORE', e.x, e.y, 96, '#ffcf5a'); if (e.T.hp < e.T.max) evtBarBox(e.x, e.y, 88, e.T.hp / e.T.max, e.hitT > 0 ? '#ff7a5a' : '#ffcf5a'); } },
  lights(e, L) { if (e.st === 'open') L(e.x, e.y, 150, '255,170,80', 0.45 + 0.1 * Math.sin(G.t * 9)); },
});

/* ---------- a support weapon nobody ordered ---------- */
const CARGO = ['mg', 'rocket', 'gl', 'arc', 'flame', 'rail', 'acannon', 'beam', 'ccannon', 'kestrel'];
evtAdd({
  id: 'cargo', name: 'STRAY CARGO', col: '#6fc8ff', icon: 'evgun', min: 2,
  can: () => CARGO.some(id => WEAPONS[id]),
  pick(e) { const s = evtSpot(800, 1500, { pad: 56 }); if (!s) return false; Object.assign(e, s); },
  begin(e) {
    const have = G.player.weapons[1] && G.player.weapons[1].id, L = CARGO.filter(id => WEAPONS[id] && id !== have); e.gun = L[(Math.random() * L.length) | 0];
    e.t = 85; e.st = 'fly'; e.fly = 13; e.jet = Math.random() * TAU;
    evtSay(e, 'Wrong drop zone: a crate with a ' + WEAPONS[e.gun].name + ' lands in 13 s', 'Yours if you get there. They heard it too');
    evtStory('Varga: "That crate was not for you. It is now. Sign for it later."');
  },
  step(e, dt, w) {
    if (e.st === 'fly') {
      const was = e.fly; e.fly -= dt; if (was > 8 && e.fly <= 8) evtWave(e.x, e.y, evtCount(4, 0.5), { far: 700 }); if (was > 1.6 && e.fly <= 1.6) { G.jets.push({ x: e.x, y: e.y, ang: e.jet, t: 0, max: 1.6 }); AU.play('jet', 0, e.x, e.y); }
      if (e.fly <= 0.8 && !e.pod) { e.pod = { kind: e.gun, x: e.x, y: e.y, ang: e.jet, fall: 1, landed: false, used: false, life: 0 }; G.pods.push(e.pod); }
      if (e.pod && e.pod.landed) { e.st = 'land'; e.x = e.pod.x; e.y = e.pod.y; e.weap = e.pod.weap; e.more = 14; }
      return;
    }
    if (G.player.weapons.includes(e.weap)) return evtEnd('won', WEAPONS[e.gun].name + ' is yours');
    if (!G.pods.includes(e.pod)) return evtEnd('off');
    e.more -= dt; if (e.more <= 0) { e.more = 99; evtWave(e.x, e.y, evtCount(2, 0.4), { far: 620 }); }
    if (Math.random() < dt * 5) { const q = part(e.x, e.y + v25Lift(20), G.wind.x + rand(-6, 6), -rand(40, 70), rand(1.6, 2.4), 8, 'rgba(90,180,255,.35)', 0.985, 13); q.kind = 3; } // blue marker smoke
  },
  over(e, how) { const i = G.pods.indexOf(e.pod); if (how !== 'won' && i >= 0) { G.pods.splice(i, 1); if (how === 'late') { explode(e.x, e.y, 50, 50, true); msg('The crate burned itself: nobody signed for it', '#ffb27a'); } } },
  sub: e => e.st === 'fly' ? 'Dropping in ' + Math.ceil(e.fly) + ' s' : WEAPONS[e.gun].name,
  points(e, out) { evtPts(e, out, e.x, e.y, 'CARGO'); },
  bot: e => ({ x: e.x, y: e.y, why: 'cargo', take: true }),
  draw(e, vis) { if (EV.live === e && vis(e.x, e.y, 90)) evRing(e.x, e.y, 46, '#6fc8ff', 0.5, e.st === 'fly' ? 1 - e.fly / 13 : null); },
  lights(e, L) { if (e.st === 'land') L(e.x, e.y, 130, '90,180,255', 0.4 + 0.15 * Math.sin(G.t * 5)); },
});

/* ---------- somebody else's shells, walking ---------- */
evtAdd({
  id: 'barrage', name: 'STRAY BARRAGE', card: 'BARRAGE', col: '#ff8a4a', icon: 'evshell', min: 3,
  pick(e) {
    const crowd = L => { let n = 0; for (const a of G.aliens) if (a.hp > 0 && !a.colo) { const u = evtAlong(L, a.x, a.y); if (u > 0 && u < L.len && Math.abs(evtSide(L, a.x, a.y)) < 150) n++; } return Math.min(3, n / 5); };
    e.L = evtLane(2600, [40, 260], 125, 60, crowd); if (!e.L) return false; e.x = e.L.x0; e.y = e.L.y0;
  },
  begin(e) {
    e.u = 0; e.go = 8; e.n = 0; e.hot = true; e.sp = 92; e.every = 1.05; e.t = e.go + e.L.len / e.sp * e.every + 4;
    evtSay(e, 'Shells for another front will walk through here in 8 s', 'Clear the lane, or lead them into it: samples for every 2 killed');
    evtStory('Varga: "Another battery misread its map. I have asked them to stop. Loudly."'); AU.play('siren');
  },
  step(e, dt) {
    const L = e.L; if (e.go > 0) { e.go -= dt; if (e.go <= 0) e.next = 0; return; }
    e.next -= dt; if (e.next > 0) return; e.next = e.every;
    if (e.u > L.len) { if (e.u < 1e8) { e.u = 1e9; e.next = 2; return; } if (e.pay) evtSpill(G.player.x, G.player.y, 0, 0); const c = Math.min(6, Math.floor(e.n / 2)); if (c) evtPay(c, e.n >= 10 ? 1 : 0); return c ? evtEnd('won', 'Barrage over: ' + e.n + ' killed, ' + c + ' samples' + (e.n >= 10 ? ', 1 rare' : '')) : evtEnd('late', 'The barrage has passed'); }
    const ca = Math.cos(L.ang), sa = Math.sin(L.ang), odd = (e.row = (e.row || 0) + 1) % 2;
    for (const v of odd ? [-88, 0, 88] : [-46, 46]) { const x = L.x0 + ca * (e.u + rand(-16, 16)) - sa * (v + rand(-14, 14)), y = L.y0 + sa * e.u + ca * (v + rand(-14, 14)); if (!evtTaken(x, y, 90)) G.strikes.push({ x, y, r: 68, dmg: 280, t: 1.7 + rand(0, 0.3), warn: true, src: EVT_BARRAGE, ffMul: 0.75 }); }
    e.u += e.sp; e.x = L.x0 + ca * e.u; e.y = L.y0 + sa * e.u;
  },
  kill(e, a) { if (G.blastSrc === EVT_BARRAGE) { e.n++; } },
  sub: e => e.go > 0 ? 'First shells in ' + Math.ceil(e.go) + ' s' : e.n ? e.n + ' killed in the lane' : Math.abs(evtSide(e.L, G.player.x, G.player.y)) < 190 && evtAlong(e.L, G.player.x, G.player.y) > e.u - 120 ? 'You are in its lane' : 'Lead them into the lane',
  points(e, out) { if (e.u < 1e8) evtPts(e, out, e.x, e.y, 'SHELLS'); },
  mini(e, c, k) { if (e.u < 1e8) evtMiniLane(e.L, e.u, c, k, e.d.col); },
  bot: () => null,
  draw(e) { if (EV.live === e && e.u < 1e8) evtArrows(e.L, e.u, '#ff7a3a', 0.6); },
});

/* ---------- the pack that has your scent ---------- */
const SCENT = { wait: 62, far: 560, near: 210, flush: 300 };
evtAdd({
  id: 'scent', name: 'HUNTED', col: '#ff6a5a', icon: 'evclaw', fac: ['bugs'], min: 3,
  pick(e) { e.x = G.player.x; e.y = G.player.y; },
  begin(e) {
    const n = Math.min(7, evtCount(3, 0.35)); e.pack = evtWave(G.player.x, G.player.y, n, { types: ['hunter'], far: 700, dir: G.player.ang + Math.PI, arc: 1.2 });
    e.st = 'stalk'; e.t = SCENT.wait; e.growl = 4; e.n = e.pack.length; e.none = !e.n;
    e.pack.forEach((a, i) => { a.stalk = true; a.reveal = 0; a.shield = false; a.ev = e; a.slot = Math.atan2(a.y - G.player.y, a.x - G.player.x) + rand(-0.2, 0.2); });
    evtSay(e, 'A pack of ' + e.n + ' has your scent. They strike when the ring is closed', 'Shoot or rush one first: it stuns them all and pays double');
    evtStory('Oath Actual: "Movement behind you. It stops whenever you stop."'); AU.play('screech', 0, G.player.x - 300, G.player.y);
  },
  step(e, dt) {
    if (e.none) return evtEnd('off');
    const p = G.player, live = e.pack.filter(a => a.hp > 0); e.pack = live;
    if (!live.length) { const c = e.first ? 4 : 2, r = e.first ? 1 : 0; evtPay(c, r); return evtEnd('won', (e.first ? 'You hunted the hunters: ' : 'Pack beaten: ') + c + ' samples' + (r ? ', 1 rare' : '')); }
    if (e.st !== 'stalk') return;
    if (!e.alive) { e.t = Math.max(e.t, 14); for (const a of live) { evtPassive(a); a.aggro = false; a.rally = null; } return; }
    let hit = null; const close = lerp(SCENT.near, SCENT.far, clamp((e.t - 3) / (SCENT.wait - 3), 0, 1));
    for (const a of live) {
      const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy), off = Math.abs(angDiff(p.ang, Math.atan2(dy, dx)));
      if (a.hp < a.max || a.stun > 0 || (d < SCENT.flush && off < 0.45 && p.sprint && lineOfSight(p.x, p.y, a.x, a.y)) || d < 95) { hit = a; break; }
      if (a.aggro && a.hp === a.max) a.aggro = a.spotted = false;
      // they keep to the sides and behind: a place on the ring slides away from where he looks
      const an = angDiff(p.ang, a.slot); if (Math.abs(an) < 1.1) a.slot += (an >= 0 ? 1 : -1) * dt * 0.7;
      const tx = p.x + Math.cos(a.slot) * close, ty = p.y + Math.sin(a.slot) * close; evtPassive(a);
      if (d2(a.x, a.y, tx, ty) > 70 * 70) { a.rally = a.rally || { x: 0, y: 0 }; a.rally.x = tx; a.rally.y = ty; } else { a.rally = null; a.wx = a.x; a.wy = a.y; a.ang += angDiff(a.ang, Math.atan2(-dy, -dx)) * Math.min(1, dt * 6); }
    }
    e.growl -= dt; if (e.growl <= 0) { const a = live[(Math.random() * live.length) | 0]; e.growl = lerp(1.6, 5, clamp(e.t / SCENT.wait, 0, 1)); AU.play(Math.random() < 0.5 ? 'growl' : 'chitter', 0, a.x, a.y); e.eye = a; e.eyeT = 0.9; }
    if (e.eyeT > 0) e.eyeT -= dt;
    if (hit) { e.first = true; for (const a of live) { a.stun = Math.max(a.stun || 0, 1.6); } AU.play('stagger', 0, hit.x, hit.y); msg('You turned on them! The pack is stunned', '#7dff8a'); this.loose(e, live); }
    else if (e.t <= 1) { AU.play('screech', 0, p.x, p.y); msg('They jump!', '#ff6a5a'); this.loose(e, live); }
  },
  loose(e, live) { e.st = 'fight'; e.hot = true; e.t = 45; const p = G.player; for (const a of live) { a.aggro = a.spotted = true; a.stalk = false; a.rally = null; a.lastX = p.x; a.lastY = p.y; a.losT = 0; } },
  over(e, how) { if (how === 'late' && e.pack.length) msg('The pack has lost interest', '#c8d0d8'); for (const a of e.pack) { a.aggro = a.spotted = false; } evtVanish(e.pack); },
  sub: e => e.st === 'stalk' ? 'Strike first' : e.pack.length + ' left',
  prog: e => e.st === 'stalk' ? 1 - e.t / SCENT.wait : 1 - e.pack.length / e.n,
  points(e, out) { let b = null, bd = 1e18; for (const a of e.pack) { const d = d2(a.x, a.y, G.player.x, G.player.y); if (a.hp > 0 && d < bd) { bd = d; b = a; } } if (b) evtPts(e, out, b.x, b.y, 'HUNTER'); },
  mini(e, c, k, pulse) { c.fillStyle = '#ff6a5a'; for (const a of e.pack) if (a.hp > 0) { c.beginPath(); c.arc(a.x * k, a.y * k, 2 + pulse, 0, TAU); c.fill(); } },
  bot(e) { const p = G.player; if (!e.pack.length) return null; const a = e.pack.reduce((b, q) => d2(q.x, q.y, p.x, p.y) < d2(b.x, b.y, p.x, p.y) ? q : b); return { x: a.x, y: a.y, why: 'scent' }; },
  air(e, vis) { // two cold eyes in the dark, wherever one of them is standing
    if (e.st !== 'stalk') return; const im = lightSprite('255,90,60'), go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter';
    for (const a of e.pack) if (a.hp > 0 && vis(a.x, a.y, 30)) {
      const z = V25.on ? v25Lift(groundZ(a.x, a.y) + 24) : 0, ca = Math.cos(a.ang), sa = Math.sin(a.ang), k = (Math.sin(G.t * 1.7 + a.slot * 5) > -0.92 ? 0.85 : 0.1) * (e.eye === a && e.eyeT > 0 ? 1 : 0.7), r = e.eye === a && e.eyeT > 0 ? 9 : 6;
      ctx.globalAlpha = ga * k; for (const s of [-1, 1]) { const x = a.x + ca * 11 - sa * 4.5 * s, y = a.y + sa * 11 + ca * 4.5 * s + z; ctx.drawImage(im, x - r, y - r, r * 2, r * 2); }
    }
    ctx.globalCompositeOperation = go; ctx.globalAlpha = ga;
  },
});

/* ---------- a herd on the move ---------- */
evtAdd({
  id: 'herd', name: 'HERD CROSSING', card: 'HERD', col: '#e0b46e', icon: 'evherd', fac: ['bugs'], min: 3,
  pick(e) { e.L = evtLane(2900, [260, 440], 150, 40, evtSmooth); if (!e.L) return false; e.x = e.L.x0; e.y = e.L.y0; },
  begin(e) {
    e.left = Math.min(46, Math.round((24 + lvlScale(G.level) * 2) * Math.min(1.4, G.diff.group))); e.max = e.left; e.go = 7; e.next = 0; e.out = []; e.n = 0; e.t = 70;
    evtSay(e, 'A migrating herd passes through in 7 s. It ignores you if you stay out of its way', 'Every 3 you kill pay a sample. The rest fight back in packs');
    evtStory('Oath Actual: "They are not attacking. They are leaving. I would like to know what from."'); AU.play('rumble');
  },
  step(e, dt) {
    const L = e.L, ca = Math.cos(L.ang), sa = Math.sin(L.ang), p = G.player;
    if (e.go > 0) { e.go -= dt; return; }
    e.next -= dt; if (e.next <= 0 && e.left > 0) {
      e.next = 0.5; for (let i = 0; i < 3 && e.left > 0; i++) {
        e.left--; const v = rand(-1, 1) * L.half * 0.85; let x = 0, y = 0, k = 0;
        for (; k < 10; k++) { const u = rand(-20, 20) - k * 90; x = L.x0 - sa * v + ca * u; y = L.y0 + ca * v + sa * u; if (freeSpot(x, y, 18) && !inView(x, y, 30)) break; } // farther back while the start is in sight
        if (k === 10) continue;
        const a = spawnAlien(e.left % 9 === 4 ? 'spitter' : 'skitter', x, y, false, true); if (!a) continue;
        a.emerge = 0; a.shield = false; a.front = undefined; a.ev = e; a.lane = v; a.ang = L.ang; e.out.push(a);
      }
    }
    e.boom = (e.boom || 0) - dt; let near = false;
    for (let i = e.out.length - 1; i >= 0; i--) {
      const a = e.out[i]; if (a.hp <= 0) { e.out.splice(i, 1); continue; }
      const u = evtAlong(L, a.x, a.y), d = d2(a.x, a.y, p.x, p.y); if (d < 700 * 700) near = true;
      if (!a.mad && a.hp < a.max) { e.angry = true; for (const b of e.out) if (!b.mad && d2(a.x, a.y, b.x, b.y) < 110 * 110) { b.mad = true; b.aggro = true; b.lastX = p.x; b.lastY = p.y; } a.mad = true; continue; }
      if (a.mad) continue;
      if (e.alive && d < (a.r + p.r + 16) ** 2 && !p.jumpT) { a.mad = a.aggro = true; continue; } // you stood in its way
      a.hangT = (a.hangT || 0) + dt; if (a.hangT > 2) { a.hangT = 0; if (u - (a.u0 ?? -99) < 50) { a.hang = (a.hang || 0) + 1; a.lane = rand(-1, 1) * L.half; } a.u0 = u; } // caught on a rock: try another line
      if (a.hang > 3) { a.rally = null; if (!inView(a.x, a.y, 40)) a.hp = 0; e.out.splice(i, 1); continue; } // a straggler stays behind
      a.aggro = a.spotted = false; evtPassive(a); a.rally = a.rally || { x: 0, y: 0 }; const t = Math.min(L.len + 80, u + (a.hang ? 520 : 260)); a.rally.x = L.x0 + ca * t - sa * a.lane; a.rally.y = L.y0 + sa * t + ca * a.lane;
      if (u > L.len - 60) { if (!inView(a.x, a.y, 40)) { a.hp = 0; e.out.splice(i, 1); continue; } a.rally.x += ca * 400; a.rally.y += sa * 400; }
      if (Math.random() < dt * 2.2 && inView(a.x, a.y, 20)) { const q = part(a.x - ca * 12, a.y - sa * 12, rand(-14, 14), rand(-14, 6), rand(0.8, 1.4), rand(7, 12), 'rgba(' + hexRgb(G.world.pal.ground) + ',.35)', 0.96, 14); q.kind = 3; }
    }
    if (near && e.boom <= 0) { e.boom = 2.4; AU.play('rumble'); G.shake = Math.max(G.shake, 1.6); }
    if (!e.left && (!e.out.length || (e.n >= 3 && e.t < 0.3))) this.done(e); // whoever is still angry then keeps fighting, the hunt is paid
    else if (!e.left && e.t > 25 && !e.out.some(a => !a.mad)) e.t = 25; // only the angry ones are left
  },
  done(e) { const c = Math.min(8, Math.floor(e.n / 3)); if (c) evtPay(c, e.n >= 18 ? 1 : 0); evtEnd(c ? 'won' : 'late', c ? 'Herd hunted: ' + e.n + ' killed, ' + c + ' samples' + (e.n >= 18 ? ', 1 rare' : '') : 'The herd has moved on'); },
  kill(e, a) { if (a.ev === e) e.n++; },
  over(e, how) { if (how === 'late' && e.n >= 3) { const c = Math.min(8, Math.floor(e.n / 3)); if (e.t <= 0) { evtPay(c, 0); msg('Herd hunted: ' + c + ' samples', '#7dff8a'); } } for (const a of e.out) if (!a.mad) a.rally = null; evtVanish(e.out); },
  sub: e => e.go > 0 ? 'Here in ' + Math.ceil(e.go) + ' s' : e.n ? e.n + ' killed · 1 sample per 3' : 'Avoid it or hunt it',
  points(e, out) { if (e.go > 0) return evtPts(e, out, e.x, e.y, 'HERD'); let x = 0, y = 0, n = 0; for (const a of e.out) if (!a.mad) { x += a.x; y += a.y; n++; } if (n) evtPts(e, out, x / n, y / n, 'HERD'); },
  mini(e, c, k) { evtMiniLane(e.L, 0, c, k, e.d.col); c.fillStyle = '#ffd98a'; for (const a of e.out) c.fillRect(a.x * k - 1, a.y * k - 1, 2, 2); },
  bot(e) { const p = G.player, a = e.out.reduce((b, q) => !b || d2(q.x, q.y, p.x, p.y) < d2(b.x, b.y, p.x, p.y) ? q : b, null); return a ? { x: a.x, y: a.y, why: 'herd', hunt: a } : null; },
  draw(e) { if (EV.live === e && e.left > 0) evtArrows(e.L, 0, '#e0b46e', 0.5); },
});

/* ---------- a wounded titan going home ---------- */
evtAdd({
  id: 'giant', name: 'WOUNDED TITAN', card: 'TITAN', col: '#c8e05a', icon: 'evgiant', fac: ['bugs'], min: 5,
  pick(e, w) {
    const p = G.player;
    for (let k = 0; k < 8; k++) { // a start beside the soldier, and a living nest a long walk away
      const s = evtSpot(560, 1000, { pad: k < 4 ? 74 : 62 }); if (!s) return false;
      const L = w.nests.filter(n => !n.dead).map(n => ({ n, d: Math.hypot(n.x - s.x, n.y - s.y) })).filter(q => q.d > 900 && q.d < 3600).sort((a, b) => a.d - b.d);
      if (L.length) { Object.assign(e, s); e.home = L[0].n; return true; }
    }
    return false;
  },
  begin(e) {
    const a = spawnAlien('titan', e.x, e.y, false, true); e.a = a; e.t = 90; e.st = 'limp'; if (!a) return;
    a.emerge = 0; a.max = a.hp; a.hp = Math.min(a.max * 0.55, 2500 * G.diff.hp); a.hurt0 = a.hp; a.open = true; a.ev = e; a.wound = true; a.ang = Math.atan2(e.home.y - a.y, e.home.x - a.x);
    e.kin = evtWave(e.x, e.y, Math.min(6, evtCount(2, 0.3)), { types: ['skitter', 'hunter'], far: 560 });
    evtSay(e, 'A Bile Titan is limping home, shot open. Any gun can hurt it now', 'Kill it before it is back: 4 samples and 2 rare. It will turn and fight');
    evtStory('Varga: "Somebody else did the hard part. Go and take the credit."'); AU.play('roar', 0, e.x, e.y);
  },
  step(e, dt) {
    const a = e.a, p = G.player; if (!a) return evtEnd('off');
    if (a.hp <= 0) { evtSpill(a.x, a.y, 4, 2); return evtEnd('won', 'Titan finished: 4 samples, 2 rare'); }
    e.x = a.x; e.y = a.y; const L = Math.hypot(e.home.x - a.x, e.home.y - a.y);
    if (Math.random() < dt * 9 && inView(a.x, a.y, 80)) ichor(a.x + rand(-30, 30), a.y + rand(-26, 26), rand(-1, 1), rand(-1, 1), 2, '#a8e03a', 60);
    for (const b of e.kin) if (b.hp > 0 && !b.aggro) { b.rally = b.rally || { x: 0, y: 0 }; b.rally.x = a.x + (b.side || 1) * 80; b.rally.y = a.y + 50; }
    if (e.st === 'limp') {
      const hurt = a.hp < a.hurt0 - 1; if (hurt && !e.woke) { e.woke = true; msg('The titan knows you are here. It still wants to go home', '#ffd98a'); AU.play('roar', 0, a.x, a.y); for (const b of e.kin) if (b.hp > 0) { b.aggro = true; b.lastX = p.x; b.lastY = p.y; } }
      if (a.hp < a.hurt0 * 0.5 || (e.alive && d2(a.x, a.y, p.x, p.y) < 120 * 120)) { e.st = 'stand'; e.hot = true; e.t = Math.max(e.t, 60); a.aggro = true; a.rally = null; a.lastX = p.x; a.lastY = p.y; msg('Last stand! Watch the bile beam', '#ff9a3a'); AU.play('roar', 1, a.x, a.y); G.shake = Math.max(G.shake, 6); return; }
      a.aggro = a.spotted = false; a.state = 0; evtPassive(a); a.rally = { x: e.home.x, y: e.home.y };
      if (L < 210) return evtEnd('lost', 'The titan is back in its nest');
    } else { a.aggro = true; if (!e.alive) e.t = Math.max(e.t, 25); }
  },
  over(e, how) { const a = e.a; if (how !== 'won' && a && a.hp > 0) { if (inView(a.x, a.y, 60)) { evtPuff(a.x, a.y); burst(a.x, a.y, 30, '#5a4630', 200, 0.9, 5); } a.hp = 0; if (how === 'late') msg('The titan has dug itself in', '#c8d0d8'); } evtVanish(e.kin || []); },
  sub: e => e.st === 'limp' ? Math.round(Math.max(0, Math.hypot(e.home.x - e.x, e.home.y - e.y) - 210) / 10) + ' m from its nest' : 'Finish it',
  prog: e => e.a ? e.a.hp / e.a.hurt0 : 0,
  points(e, out) { evtPts(e, out, e.x, e.y, 'TITAN'); },
  bot: e => ({ x: e.x, y: e.y, why: 'giant', hunt: e.a }),
  air(e, vis) { // the torn back plates: an open, glowing wound
    const a = e.a; if (!a || a.hp <= 0 || !vis(a.x, a.y, 120)) return; const k = 0.6 + 0.4 * Math.sin(G.t * 4), z = V25.on ? v25Lift(groundZ(a.x, a.y) + 74) : 0, x = a.x - Math.cos(a.ang) * 14, y = a.y - Math.sin(a.ang) * 14 + z, go = ctx.globalCompositeOperation, ga = ctx.globalAlpha;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, V25.on ? 0.75 : 1); ctx.rotate(a.ang + 0.7);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 30); g.addColorStop(0, 'rgba(30,8,4,.95)'); g.addColorStop(0.7, 'rgba(60,16,8,.8)'); g.addColorStop(1, 'rgba(60,16,8,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 31, 12, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * k; ctx.drawImage(lightSprite('190,255,70'), -32, -14, 64, 28); ctx.globalAlpha = ga * 0.7; for (const s of [-12, 0, 11]) ctx.drawImage(lightSprite('255,190,80'), s - 5, -5, 10, 10);
    ctx.restore(); ctx.globalCompositeOperation = go; ctx.globalAlpha = ga;
  },
  lights(e, L) { if (e.a && e.a.hp > 0) L(e.x, e.y, 150, '170,230,70', 0.45); },
});

/* ---------- the Tithe takes back your radio ---------- */
evtAdd({
  id: 'jammer', name: 'REPOSSESSION JAMMER', card: 'JAMMER', col: '#ff5a48', icon: 'evjam', fac: ['tithe'], min: 2, sheets: ['obj-post'],
  pick(e) { const s = evtSpot(620, 1250, { pad: 50 }); if (!s) return false; Object.assign(e, s); },
  begin(e) {
    e.t = 100; e.done = true; e.hp = e.max = (260 + lvlScale(G.level) * 26) * G.diff.hp; e.hot = false; e.on = 3;
    e.crew = evtWave(e.x, e.y, Math.min(8, evtCount(2, 0.4)), { types: ['bailiff', 'shear', 'bailiff', 'bailiff', 'shear', 'levy'], far: 560 }); for (const a of e.crew) { a.x += (e.x - a.x) * 0.5; a.y += (e.y - a.y) * 0.5; if (inView(a.x, a.y, 30)) { a.x += a.x - G.player.x > 0 ? 300 : -300; } pushOut(a, a.r); }
    evtSay(e, 'The Tithe is repossessing your radio. No call-ins while its mast stands', 'Shoot the mast down: every call-in is ready again. It leaves by itself');
    evtStory('Tithe broadcast: "Your orbital account is overdue. Service is suspended."');
  },
  step(e, dt) {
    if (e.on > 0) { e.on -= dt; if (e.on <= 0) { msg('Call-ins jammed', '#ff5a48'); AU.play('err'); } }
    e.flash = Math.max(0, (e.flash || 0) - dt); e.ping = (e.ping || 0) - dt; if (e.ping <= 0) { e.ping = 2.2; AU.play('zap', 0, e.x, e.y); }
    for (const a of e.crew) if (a.hp > 0 && !a.aggro && !a.rally && d2(a.x, a.y, e.x, e.y) > 190 * 190) a.rally = { x: e.x + rand(-90, 90), y: e.y + rand(-90, 90) };
    if (e.hp <= 0) {
      explode(e.x, e.y, 70, 90, true); e.dead = true;
      for (const id in G.cd) if (id !== 'extract' && !(CALLIN_BY_ID[id] && CALLIN_BY_ID[id].uses)) G.cd[id] = Math.min(G.cd[id], 0.05);
      evtPay(2, 0); AU.play('ready'); return evtEnd('won', 'Radio back: every call-in is ready. 2 samples');
    }
  },
  hurt(e, dmg) { if (e.hp <= 0) return; e.hp -= dmg; e.flash = 0.1; AU.play('metalhit', 0, e.x, e.y); for (const a of e.crew) if (a.hp > 0 && !a.aggro) { a.aggro = true; a.lastX = G.player.x; a.lastY = G.player.y; } },
  bullet(e, b) { if (e.hp <= 0 || d2(b.x, b.y, e.x, e.y) > 24 * 24) return false; this.hurt(e, b.dmg); burst(b.x, b.y, 5, '#ffb060', 90, 0.3, 2); return true; },
  blast(e, x, y, r, dmg) { const d = Math.sqrt(d2(x, y, e.x, e.y)); if (e.hp > 0 && d < r + 16) this.hurt(e, dmg * (1 - d / (r + 16) * 0.5)); },
  jam(e) { return e.on > 0 ? '' : 'Call-ins jammed: shoot down the Tithe mast'; },
  over(e, how) { if (how === 'late') { msg('The Tithe packs up its mast. Call-ins are back', '#c8d0d8'); evtPuff(e.x, e.y); e.dead = true; } if (how === 'off') e.dead = true; for (const a of e.crew) if (a.hp > 0) a.rally = null; },
  sub: e => e.on > 0 ? 'Mast going up' : 'No call-ins · shoot the mast',
  prog: e => e.hp / e.max,
  points(e, out) { evtPts(e, out, e.x, e.y, 'JAMMER'); },
  mini(e, c, k, pulse) { c.save(); c.strokeStyle = '#ff5a48'; c.globalAlpha = 0.9 - ((G.t * 0.6) % 1) * 0.8; c.beginPath(); c.arc(e.x * k, e.y * k, 3 + ((G.t * 0.6) % 1) * 12, 0, TAU); c.stroke(); c.restore(); },
  bot: e => ({ x: e.x, y: e.y, why: 'jammer', smash: e }),
  solid: e => e.dead ? [] : [[e.x, e.y, 13]],
  draw(e, vis) {
    if (e.dead || !vis(e.x, e.y, 130)) return;
    const f = (G.t * 0.7) % 1, gy = e.y + v25Lift(groundZ(e.x, e.y)); ctx.save(); ctx.strokeStyle = '#ff5a48'; ctx.lineWidth = 3; for (const o of [0, 0.5]) { const k = (f + o) % 1; ctx.globalAlpha = (1 - k) * 0.5; ctx.beginPath(); ctx.arc(e.x, gy, 14 + k * 90, 0, TAU); ctx.stroke(); } ctx.restore();
    v25Put(evDrawMast, e);
  },
  marks(e) { if (EV.live !== e || !inView(e.x, e.y, 0)) return; evLabel('JAMMER', e.x, e.y, 128, '#ff7a68'); if (e.hp < e.max) evtBarBox(e.x, e.y, 120, e.hp / e.max, e.flash > 0 ? '#fff' : '#ff5a48'); },
  lights(e, L, E) { if (!e.dead) { const k = 0.4 + 0.3 * Math.sin(G.t * 8); L(e.x, e.y, 140, '255,80,60', k); E(e.x, e.y + v25Lift(groundZ(e.x, e.y) + 96), 16, '255,80,60', k); } },
});
function evMast25(q) { if (!pl25Ok('obj-post')) return false; pl25Begin(q.x, q.y); if (q.flash > 0) PL25.fl = 0.7; pl25Cell('obj-post', 2, 0, 0, 0, null, 1.9); pl25End(); }
function evDrawMast(q) { if (V25.on && pl25Hook(evMast25, q)) return; paintObj('postplanted', q.x, q.y - 18, 68, 92); }
