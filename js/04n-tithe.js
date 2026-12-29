/* Tithe group behaviour on top of 04n-tactics.js (docs/enemies.md, "The Tithe in a group"). A squad fights as one collection team:
   - Bailiffs work in two teams. One watches and shoots, the other runs to its next place, then they swap (bounding overwatch). The watching team
     shoots from cover, from high ground, or walks behind a Surety. When he drops out of sight one or two of them fire at the spot where he was last seen.
   - Shears wait behind the line until it is in place, then all go in together from both sides, and pull back for the next wave.
   - Two Assessors take a corner each, so each sees the other's back; when he gets behind one, the Shears go for him at once.
   - Levies shell the place where he hides and walk away from a rush. A Lien that sees him tells every squad near it (a red light at his feet).
   - Hurt light units hide behind a heavy; a broken squad falls back to a fabricator, or to the next squad. Smoke makes everybody spread out and wait.
   Per unit c.u: k = its number, side, mode (TM), x, y = where it goes, until. Per squad s.mem: turn = the team that moves, swapT, wave, waveT. */
const TM = { none: 0, move: 1, wall: 2, hide: 3, smoke: 4 }; // move = running to its next place, wall = walks behind a Surety, hide = hurt, behind a heavy
const TITHE = {
  SWAP: [3, 2.6, 2.3, 2],          // seconds a team moves before they swap
  WAIT: [7, 6, 4.5, 3.5],          // longest the Shears wait for the line
  WAVE: [6, 7, 9, 12],             // how long a wave of Shears lasts
  REST: [5, 4, 3.2, 2.4],          // and the shortest wait after it: the gap to push in
  SUP: [0, 1.6, 1.2, 0.9],         // seconds between bursts at his last place (0 = never)
  SHELL: [9, 7, 5.5, 4.5],         // seconds between shells hurried up because he hides
  spotT: -9, beepT: 0, scanT: 0, told: null,
};
function titheOn() { return isMach(); }

/* ---------- small things ---------- */
function titheU(a) { const c = a.tc; return c.u || (c.u = { k: TITHE.n = (TITHE.n || 0) + 1, side: 1, mode: TM.none, x: a.x, y: a.y, until: 0, heavy: null, pick: ((TITHE.n * 0.618034) % 1) }); }
function titheBusy(a) { return !!(a.state || a.stun > 0 || a.emerge > 0); }
/* a clear line to a spot that isn't the soldier (counts against the core's sight-line budget) */
function titheClear(a, x, y) { TACT.los--; S25.who = null; return lineOfSight(a.x, a.y, x, y); }
/* a point behind unit h, seen from the soldier; two files */
function titheBehind(u, a, h) {
  const p = G.player, d = Math.hypot(h.x - p.x, h.y - p.y) || 1, ux = (h.x - p.x) / d, uy = (h.y - p.y) / d, o = h.r + a.r + 16, w = (u.k & 1 ? 1 : -1) * 17;
  u.x = h.x + ux * o - uy * w; u.y = h.y + uy * o + ux * w; return tactOpen(u.x, u.y, a.r);
}
/* falling back: behind the walls of a fabricator if one is on the far side of him, else to friends or straight away (core) */
function titheFallback(a) {
  if (!tactRetreat(a)) return false;
  const c = a.tc, p = G.player, d0 = d2(a.x, a.y, p.x, p.y); let bd = 750 * 750, b = null;
  for (const n of G.world.nests) { if (n.dead || !n.fab) continue; const d = d2(n.x, n.y, a.x, a.y); if (d < bd && d2(n.x, n.y, p.x, p.y) > d0 + 100 * 100) { bd = d; b = n; } }
  if (b) {
    const l = Math.hypot(b.x - p.x, b.y - p.y) || 1, g = Math.atan2(b.y - p.y, b.x - p.x) + (titheU(a).pick - 0.5) * 1.6, x = b.x + Math.cos(g) * (FAB_R + 62), y = b.y + Math.sin(g) * (FAB_R + 62);
    if (l > 200 && tactOpen(x, y, a.r)) { c.bx = x; c.by = y; c.roleT = TACT.t + 5; }
  }
  titheU(a).mode = TM.none; return true;
}
/* the next place of a running Bailiff: closer if he is far, and always on its own part of a wide arc in front of him */
function titheBound(a, s, nL, D) {
  const p = G.player, u = titheU(a), c = a.tc, M = s.mem, d = Math.hypot(a.x - p.x, a.y - p.y) || 1, H = M.h0;
  if (H && D.i && u.k % 3 === 1 && H.type === 'assessor' && d2(H.x, H.y, a.x, a.y) < 300 * 300 && d2(H.x, H.y, p.x, p.y) > 220 * 220 && titheBehind(u, a, H)) { u.mode = TM.move; u.until = TACT.t + 3.4; c.cov = null; c.covT = 0; return true; } // the Assessor is cover that walks
  const want = 285 + u.pick * 75, R = d > want + 40 ? Math.max(want, d - 160) : want, fan = Math.min(2.1, 0.3 + 0.36 * nL), g = s.b + (u.pick - 0.5) * fan + (M.swaps & 2 ? 0.16 : -0.16) * u.side;
  for (let k = 0; k < 6; k++) {
    const q = g + (k + 1 >> 1) * (k & 1 ? 1 : -1) * 0.2, r = R + (k > 2 ? 45 : 0), x = p.x + Math.cos(q) * r, y = p.y + Math.sin(q) * r;
    if (!tactOpen(x, y, a.r) || d2(x, y, a.x, a.y) > 330 * 330) continue;
    u.x = x; u.y = y; u.mode = TM.move; u.until = TACT.t + 3.4; c.cov = null; c.covT = 0; return true; // cover is looked for again at the new place
  }
  return false;
}
/* a burst at the place where he was last seen (updateMachine fires it: a.sup) */
function titheSuppress(a, s) {
  a.sup = true; a.state = 1; a.stT = 0.65; const g = Math.random() * TAU, r = rand(6, 26); a.aimX = s.px + Math.cos(g) * r; a.aimY = s.py + Math.sin(g) * r; AU.play('servo', 1, a.x, a.y);
}

/* ---------- the plan, every 0.4 s per squad ---------- */
function tithePlan(s, D) {
  const M = s.mem, t = TACT.t, p = G.player, i = D.i;
  if (M.turn === undefined) { M.turn = 0; M.swaps = 0; M.swapT = 0; M.wave = 0; M.waveT = t; M.rest = 0; M.supT = 0; M.shellT = 0; M.smokeT = 0; M.smoke = false; M.h0 = M.h1 = null; M.lb = s.b; M.ld = 330; M.broke = false; }
  if (M.broke && s.n >= 6 && !tactShaken(s)) { M.broke = false; s.peak = s.n; } // friends joined: it counts anew
  if (D.retreat && tactShaken(s) && !M.broke) { M.broke = true; for (let k = 0; k < s.n; k++) if (!tdHeavy(s.m[k])) titheFallback(s.m[k]); }

  // who is here
  let nL = 0, nB = 0, nV = 0, set = 0, ld = 0, lx = 0, ly = 0, moving = 0, sup = 0; M.h0 = M.h1 = null;
  for (let k = 0; k < s.n; k++) {
    const a = s.m[k], ty = a.type, d = Math.hypot(a.x - p.x, a.y - p.y) || 1;
    if (ty === 'shear') { nB++; continue; }
    if (ty === 'assessor' || ty === 'surety') { if (!M.h0) M.h0 = a; else if (ty === 'assessor' && M.h0.type !== 'assessor') { M.h1 = M.h0; M.h0 = a; } else if (!M.h1) M.h1 = a; }
    if (ty === 'levy') nV++;
    if (ty === 'bailiff') { nL++; ld += d; lx += (a.x - p.x) / d; ly += (a.y - p.y) / d; if (a.tc.u && a.tc.u.mode === TM.move) moving++; if (a.sup) { if (a.state) sup++; else a.sup = false; } }
    if (a.los && d < 450) set++;
  }
  if (nL) { M.ld = ld / nL; M.lb = Math.atan2(ly, lx); } else { M.ld = s.dist; M.lb = s.b; }
  const front = s.n - nB, blind = t - s.seen;

  // smoke between them and him: nobody shoots into it. After 7 s they stop waiting and come round it
  const sm = G.smokes.length > 0 && blind > 0.25 && s.dist < 700 && smokeBlocks(s.x, s.y, s.px, s.py);
  if (sm && !M.smoke) M.smokeT = t; M.smoke = sm;
  const wait = sm && t - M.smokeT < 7;

  // the two teams swap when the time is up or the runners have arrived
  let swap = false;
  if (t >= M.swapT || (moving === 0 && t > M.swapT - TITHE.SWAP[i] + 1.1 && M.swapT)) { swap = true; M.turn ^= 1; M.swaps++; M.swapT = t + TITHE.SWAP[i]; }
  const near = s.dist < 640 && nL > 1; if (i && nL && G.world.h25) tactHighFor(s);

  // Shears: wait behind the line, go together, come back
  const behind = M.h0 && M.h0.type === 'assessor' && titheRear(M.h0, p) || M.h1 && M.h1.type === 'assessor' && titheRear(M.h1, p);
  if (nB) {
    if (!front) { if (!M.wave || t - M.waveT > TITHE.WAVE[i]) { M.wave = 1; M.waveT = t; M.go = true; } } // on their own they don't wait
    else if (M.wave) { if (t - M.waveT > TITHE.WAVE[i]) { M.wave = 0; M.waveT = t; M.rest = TITHE.REST[i]; } }
    else if (!wait && t - M.waveT > M.rest && s.dist < 640 && (set >= Math.min(2, front) && t - M.waveT > 1.2 || t - M.waveT > TITHE.WAIT[i] || behind || (blind > 0.8 && t - M.waveT > 1) || (i > 1 && p.reloadT > 0.5 && set))) { M.wave = 1; M.waveT = t; s.goT = -9; s.firstT = 0; M.go = true; }
  }

  let high = 0, bn = 0, shot = false;
  for (let k = 0; k < s.n; k++) {
    const a = s.m[k], c = a.tc, u = titheU(a), d = Math.hypot(a.x - p.x, a.y - p.y);
    if (c.role === 'retreat' || c.role === 'regroup') { u.mode = TM.none; continue; }
    if (u.mode === TM.hide) { if (t < u.until && u.heavy && u.heavy.hp > 0) { titheBehind(u, a, u.heavy); tactRole(a, 'hold'); continue; } u.mode = TM.none; u.heavy = null; }
    if (D.retreat && tactHurt(a) && s.n > 1 && c.backT < t && !titheBusy(a)) { // behind the nearest heavy, else back to the others
      const h = M.h0 && d2(M.h0.x, M.h0.y, a.x, a.y) < 420 * 420 ? M.h0 : M.h1 && d2(M.h1.x, M.h1.y, a.x, a.y) < 420 * 420 ? M.h1 : null;
      if (h && titheBehind(u, a, h)) { u.mode = TM.hide; u.heavy = h; u.until = t + 4; c.backT = t + 14; c.tok = false; tactRole(a, 'hold', 0, 1); continue; }
      if (titheFallback(a)) continue;
    }
    if (wait && !a.los && d > 130) { c.linkT = t + 0.7; // spread out on an arc and wait for it to clear
      if (u.mode !== TM.smoke) { const g = s.b + ((k + 0.5) / s.n - 0.5) * Math.min(1.7, 0.24 * s.n), r = clamp(d, 230, 430) + (k & 1 ? 26 : 0), x = s.px + Math.cos(g) * r, y = s.py + Math.sin(g) * r, ok = tactOpen(x, y, a.r); u.x = ok ? x : a.x; u.y = ok ? y : a.y; u.mode = TM.smoke; }
      tactRole(a, 'hold', 0, 1); continue;
    }
    if (u.mode === TM.smoke) u.mode = TM.none;

    if (a.type === 'shear') {
      const n = bn++;
      if (!M.wave) tactRole(a, d < 130 && t - M.waveT > 2 ? 'press' : 'hold'); // (who comes to them has a fight)
      else if (M.go) { u.side = n & 1 ? 1 : -1; const round = behind || d < 180 ? false : u.pick < D.flank * 1.35 || (i > 1 && nB < 4); tactRole(a, round ? 'flank' : 'press', round ? u.side : 0); }
      else if (c.role === 'hold') tactRole(a, 'press'); else if (c.role === 'press') tactRole(a, 'press');
      continue;
    }
    if (a.type === 'bailiff') {
      u.side = u.k & 1 ? 1 : -1;
      if (u.mode === TM.move && (t > u.until || d2(a.x, a.y, u.x, u.y) < 26 * 26 || d < 150)) u.mode = TM.none;
      if (s.high && high < 2 && c.failT < t && (c.role === 'high' || c.role !== 'cover')) { high++; u.mode = TM.none; tactRole(a, 'high', 0, 3); continue; }
      const w = SPECIALS.surety && SPECIALS.surety.n ? suretyCover(a) : null; // the shield wall
      if (w && d2(w.s.x, w.s.y, p.x, p.y) > 190 * 190 && tactOpen(w.x, w.y, a.r)) { u.mode = TM.wall; u.x = w.x; u.y = w.y; tactRole(a, 'support', 0, 1); continue; }
      if (u.mode === TM.wall) u.mode = TM.none;
      if (swap && near && d < 640 && (u.k & 1) === M.turn && !c.tok && !titheBusy(a)) titheBound(a, s, nL, D);
      if (u.mode === TM.move) { tactRole(a, 'hold'); continue; }
      // suppression: he is out of sight, but they know where he was
      if (!shot && TITHE.SUP[i] && blind > 0.7 && blind < 5 && !sm && !p.dead && t > M.supT && sup < (i > 2 ? 2 : 1) && nL > 1 && !titheBusy(a) && a.atkT < 1.4 && !a.los) {
        const e = d2(a.x, a.y, s.px, s.py); if (e < 430 * 430 && e > 110 * 110 && TACT.los > 0 && titheClear(a, s.px, s.py)) { shot = true; M.supT = t + TITHE.SUP[i]; titheSuppress(a, s); continue; }
      }
      tactRole(a, D.cover && (u.pick < D.cover || c.role === 'cover') ? 'cover' : 'support');
      continue;
    }
    if (a.type === 'levy' && blind > 0.9 && blind < 3 && t > M.shellT && !sm && a.atkT > 0.9) { M.shellT = t + TITHE.SHELL[i]; a.atkT = 0.9; } // he hides: that is what they are for
    tactRole(a, c.kind === 'fire' && a.type !== 'assessor' ? 'support' : 'press');
  }
  M.go = false;
}
/* is he close behind an Assessor? */
function titheRear(h, p) { const dx = p.x - h.x, dy = p.y - h.y; return dx * dx + dy * dy < 280 * 280 && Math.abs(angDiff(h.ang, Math.atan2(dy, dx))) > 1.8; }

/* ---------- walking, every frame ---------- */
function titheSteer(a, c, s, p, dist) {
  if (!a.los) { a.mlos = false; a.mlosT = 0; } // the view it had is old: don't stand in line for a shot with it
  const u = c.u, M = s.mem; if (!u || c.role === 'regroup' || dist > TACT_FAR) return undefined;
  const sp = a.d.speed * G.diff.speed * c.spd;
  switch (a.type) {
    case 'bailiff':
      if (u.mode === TM.move) return d2(a.x, a.y, u.x, u.y) < 20 * 20 ? tactHold(a) : tactGo(a, u.x, u.y, sp * 1.3);
      if (u.mode === TM.wall) return tactGo(a, u.x, u.y, sp * 1.1);
      if (u.mode === TM.hide || u.mode === TM.smoke) return tactGo(a, u.x, u.y, sp * (u.mode === TM.hide ? 1.25 : 0.8));
      if (c.role === 'support' && a.los && dist < 400 && dist > 170 && (c.tok || a.atkT < 0.35)) return tactHold(a); // stands still to shoot
      return undefined;
    case 'shear':
      if (u.mode === TM.hide) return tactGo(a, u.x, u.y, sp);
      if (u.mode === TM.smoke) return tactGo(a, u.x, u.y, sp * 0.5);
      if (c.role === 'hold') { // behind the line, on his side of the next heavy
        const g = M.lb + ((u.k % 5) - 2) * 0.15, R = clamp(M.ld + 60, 330, 520);
        if (dist < R - 110) return tactAway(a, sp * 0.85); // coming back from a wave: out first, then round
        return tactArc(a, g, R + (u.k % 3) * 18, sp * (dist > R + 60 ? 0.9 : 0.62)) || tactHold(a);
      }
      return undefined;
    case 'assessor': {
      if (!M.h1 || M.h1.type !== 'assessor' || dist > 520) return undefined;
      const side = a === M.h0 ? 1 : a === M.h1 ? -1 : 0; if (!side) return undefined;
      if (M.aSide === undefined) M.aSide = angDiff(M.lb, Math.atan2(M.h0.y - p.y, M.h0.x - p.x)) >= angDiff(M.lb, Math.atan2(M.h1.y - p.y, M.h1.x - p.x)) ? 1 : -1; // nobody crosses over
      const g = M.lb + side * M.aSide * 0.62, off = Math.abs(angDiff(Math.atan2(a.y - p.y, a.x - p.x), g));
      if (off < 0.2) return undefined; // its own AI walks straight at him
      return tactArc(a, g, Math.max(220, Math.min(dist, 300)), sp) || undefined;
    }
    case 'levy': {
      if (u.mode === TM.smoke) { if (a.atkT < 0.3) a.atkT = 0.3; return tactGo(a, u.x, u.y, sp * 0.7); }
      const shut = dist < 340 ? ((a.x - p.x) * p.vx + (a.y - p.y) * p.vy) / dist : 0; // how fast he comes at it
      if (dist < 250 || shut > 110) return tactAway(a, sp * 1.35);
      if (!a.los && dist < 600) { // no view: shells the place the squad tells it, from where it stands
        if (c.tok && a.atkT <= 0 && !p.dead && !G.tut && d2(a.x, a.y, s.px, s.py) < 680 * 680) { a.state = 1; a.stT = 1.1; a.beepT = 0; const q = Math.random() * TAU, r = rand(0, 34); a.tx = s.px + Math.cos(q) * r; a.ty = s.py + Math.sin(q) * r; }
        return dist > 500 ? undefined : tactHold(a);
      }
      return undefined;
    }
  }
  return undefined;
}

/* ---------- Liens: what one of them sees, every squad near it knows ---------- */
function titheTick(dt) {
  const T = TITHE; if (!TACT.on || !isMach()) return;
  if ((T.scanT -= dt) <= 0) {
    T.scanT = 0.25; const p = G.player, t = TACT.t; if (t < T.spotT - 5) T.spotT = -9; // a new mission: the clock starts again
    if (!p.dead && p.dropT <= 0) for (const a of G.aliens) {
      if (a.type !== 'lien' || a.hp <= 0 || !a.aggro || !a.los || a.stun > 0) continue;
      for (const s of TACT.squads) if (t - s.seen > 0.35 && d2(s.x, s.y, a.x, a.y) < 640 * 640) { s.seen = t; s.px = p.x; s.py = p.y; T.spotT = t; T.by = a; }
    }
  }
  if (TACT.t - T.spotT < 0.5 && T.spotT >= 0) { // you can see that you are marked: a red light on you, a tone from the drone. Shoot it down and they lose you
    const p = G.player; T.beepT -= dt;
    if (T.beepT <= 0) { T.beepT = 0.9; AU.play('lockon', 0, T.by.x, T.by.y); addLight(p.x, p.y, 95, '255,60,40', 0.6, 0.7); addLight(T.by.x, T.by.y, 60, '255,60,40', 0.6, 0.7); if (T.told !== G.world) { T.told = G.world; msg('A Lien is marking you · shoot it down', '#ff9a8a'); } }
  }
}

tactPolicy('tithe', { tick: titheTick, plan: tithePlan, steer: titheSteer, tokens: { fire: [2, 4, 6, 8], melee: [3, 5, 7, 10] } });
