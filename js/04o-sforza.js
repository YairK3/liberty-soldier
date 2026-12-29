/* Sforzando: rules, sounds and effects of the burst (registry: 04n-specials.js, docs/enemies.md, docs/aaa/enemy-sforza.md). Its art, both views, is in
   07t-sforza25.js. A swollen runner: it gallops at you with the pack, digs in within SF.near, swells for SF.brace seconds and bursts.
   Shot dead it fizzes for a moment and bursts where it stands, which hurts its own pack far more than you: shoot it among the others.
     a.state 1   feet planted, swelling (a.stT = seconds left). A stun, or being thrown, calls it off.
     a.doom > 0  killed, and about to burst: hits no longer count. a.doom = -1: bursting now.
     a.limp      killed stunned or by a silent takedown: the sac just drains, nothing bursts.
     a.sw        0..1 how full the sac is (drawing), a.sfG 0..1 how close you are, a.sfP phase of its pulse */
const SF = {
  near: 70, brace: 0.55, r: 85, dmg: 40, bug: 150,         // starts to swell, how long, blast radius, damage to you at its centre, to other bugs
  fuse: 0.16, melee: 0.5, link: 0.14,                      // from death to burst: shot, killed by hand (time to get away), set off by another one (+ distance)
  shy: 78, list: [], mine: false, chain: false, n: 0, cause: 'Sforzando burst',
};
special('sforza', { name: 'Sforzando', r: 13, hp: 60, speed: 168, dmg: SF.dmg, atk: 1, color: '#c8a02a', dark: '#4a3410', armor: 0 }, {
  fac: 'bugs', ready: true, max: 4, weight: L => Math.min(8, 4 + L * 0.5),
  init(a) { a.sw = 0; a.sfG = 0; a.sfP = Math.random() * TAU; a.doom = 0; },
  step(a, dt, p, dx, dy, dist, pAlive) {
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (a.doom > 0 || a.state) { FLY.s = 0; return; } // tick() does the counting
    if (!pAlive) { if (dist < 70) FLY.s = 0; return; }
    if (a.stT > 0) a.stT -= dt; // shaken off a stun: a moment before it tries again
    if (dist < SF.near + p.r && a.stT <= 0 && a.los !== false && (!G.world.h25 || s25Reach(a))) {
      a.state = 1; a.stT = SF.brace; FLY.s = 0; a.vx *= 0.3; a.vy *= 0.3; AU.play('screech', 0, a.x, a.y);
      for (let i = 0; i < 6; i++) { const an = i / 6 * TAU, q = part(a.x + Math.cos(an) * 16, a.y + Math.sin(an) * 16, Math.cos(an) * 50, Math.sin(an) * 50, 0.45, 4, sfDust(), 0.88, 9); q.kind = 3; } // the feet go in
    }
  },
  face(a, dt, dx, dy) { if (a.doom > 0) return; const run = !a.state && a.vx * a.vx + a.vy * a.vy > 900; a.ang += angDiff(a.ang, run ? Math.atan2(a.vy, a.vx) : Math.atan2(dy, dx)) * Math.min(1, dt * (a.state ? 4 : 10)); },
  hurt(a, dmg, kx, ky, quiet, pen) {
    if (a.doom < 0 || G.tut || G.range) return dmg;
    if (a.doom > 0) return 0; // already going off
    const k = (pen === 0 ? 0.5 : 1) * (!a.aggro && !quiet && !G.ally && !a.tut && pen != null ? STEALTH.ambush : 1); // what damageAlien still does to the number
    if (a.hp > dmg * k) return dmg;
    if (G.tdQuiet || (a.stun > 0 && !a.air)) { a.limp = true; return dmg; }
    const hand = !quiet && !!MEL.blow;
    a.doom = a.doomMax = hand ? SF.melee : SF.chain ? SF.link + rand(0, 0.07) : SF.fuse;
    a.mine = SF.chain ? SF.mine : !G.ally && !(quiet && !(a.burn > 0)); a.att = !!G.attB; a.dkx = kx || 0; a.dky = ky || 0; a.state = 0; a.sw0 = a.sw;
    if (hand) AU.play('screech', 0, a.x, a.y); else AU.play('acid', 0, a.x, a.y);
    return Math.max(0, a.hp - 0.5) / k;
  },
  die(a) { if (a.doom < 0) return; if (a.limp) { const p = G.player, l = Math.hypot(a.x - p.x, a.y - p.y) || 1; G.puddles.push({ x: a.x + (a.x - p.x) / l * 16, y: a.y + (a.y - p.y) / l * 16, r: 15, life: 2.5, max: 2.5 }); } }, // on the far side: not under whoever stabbed it
  start() { SF.list.length = 0; SF.mine = SF.chain = false; if (!V25.on && paintOn() && specialOn(G.world, 'sforza') && G.faction === 'bugs') sfSheets(false).forEach(pimg); }, // 2.5D sheets: 08i-art25
  tick(dt) { sfTick(dt); },
  ground(vis) { sfGround(vis); },
  lights(L, E, vis) { sfLights(L, E, vis); },
});
function sfDust() { return 'rgba(' + (G.world ? hexRgb(G.world.pal.ground) : '120,100,80') + ',.5)'; }
function sfTick(dt) {
  const A = G.aliens, p = G.player, L = SF.list; L.length = 0;
  for (let i = 0; i < A.length; i++) { const a = A[i]; if (a.d.sp && a.d.sp.id === 'sforza' && a.hp > 0) L.push(a); } // copied: a burst removes and throws bugs
  for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.hp <= 0) continue;
    const d = Math.hypot(p.x - a.x, p.y - a.y), g = a.aggro && !p.dead ? clamp(1 - (d - SF.near) / 380, 0, 1) : 0;
    a.sfG += (g - a.sfG) * Math.min(1, dt * 5); let want = 0.3 * a.sfG * a.sfG, hot = a.sfG;
    if (a.doom > 0) {
      a.doom -= dt; const u = 1 - Math.max(0, a.doom) / a.doomMax; a.sw = Math.max(a.sw, lerp(a.sw0, 1, u)); a.sfP += dt * 60; a.vx *= 0.8; a.vy *= 0.8;
      if (Math.random() < dt * 60) sfSpurt(a); if (a.doom <= 0) sfBurst(a, false); else sfShy(a, dt); continue;
    }
    if (a.state === 1) {
      if (a.stun > 0 || a.air || a.emerge > 0) { a.state = 0; a.stT = 0.5; }
      else { if (!(a.stag > 0)) a.stT -= dt; const u = clamp(1 - a.stT / SF.brace, 0, 1); want = clamp(Math.pow(u, 0.75) + Math.sin(u * u * 28) * 0.06, 0, 1); hot = 1 + u * 2; // a heavy hit holds it up
        if (Math.random() < dt * 25 * u) sfSpurt(a); if (a.stT <= 0) { sfBurst(a, true); continue; } sfShy(a, dt); a.sw += (want - a.sw) * Math.min(1, dt * 30); }
    }
    if (a.state !== 1) a.sw += (want - a.sw) * Math.min(1, dt * 6);
    a.sfP += dt * (3 + 12 * hot);
  }
}
/* bugs that can spare a step keep clear of a swelling one. A push, not an order: it fades with distance and never stops an attack */
function sfShy(a, dt) {
  queryAliens(a.x, a.y, SF.shy + 20);
  for (let n = 0; n < nearN; n++) { const b = G.aliens[NEAR[n]]; if (b === a || b.hp <= 0 || b.r >= 25 || b.state || b.d.fly || b.under || b.colo || b.air || b.stun > 0 || b.bite > 0 || b.d.sp === a.d.sp) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d > SF.shy) continue;
    const f = 2600 * (1 - 0.6 * d / SF.shy) * dt; b.vx += dx / d * f; b.vy += dy / d * f; }
}
/* the burst. self: it did it on its own, so nothing it kills counts for you */
function sfBurst(a, self) {
  const w = G.world, h25 = w.h25, x = a.x, y = a.y, R = SF.r, fire = a.burn > 0, bz = h25 ? h25At(x, y) + (a.z || 0) + 16 : null, prior = G.ally, was = SF.chain, wasMine = SF.mine;
  SF.mine = !self && !!a.mine; G.ally = !SF.mine; SF.chain = true;
  sfFx(x, y, a.z || 0, fire);
  if (V25.on) dirBlast(x, y, R);
  // the body itself: torn skin and legs, thrown up
  a.doom = -1; a.sw = 0; if (h25) B25.blast = 60; const kl = Math.hypot(a.dkx || 0, a.dky || 0) || 1, an = Math.random() * TAU; G.attB = SF.mine && a.att; if (self) G.kills--; // it wasn't killed
  KILL.force = 'blast'; // its own torn body (04n-kills), not loose pieces
  damageAlien(a, a.hp + 1e5, a.dkx ? a.dkx / kl * 260 : Math.cos(an) * 160, a.dky ? a.dky / kl * 260 : Math.sin(an) * 160, false); G.attB = false; if (h25) B25.blast = 0;
  if (SF.mine) { G.hitMark.t = 0.18; G.hitMark.kill = true; }
  // other bugs: hard, and thrown
  queryAliens(x, y, R + ALIEN_REACH); const V = []; for (let n = 0; n < nearN; n++) { const b = G.aliens[NEAR[n]]; if (b.hp > 0 && !b.under && !(b.emerge > 0) && !(b.d.fly && (b.h || 0) > 90) && d2(x, y, b.x, b.y) < (R + b.r) ** 2) V.push(b); }
  if (h25) B25.blast = R;
  for (const b of V) { const d = Math.hypot(b.x - x, b.y - y) || 1, ux = (b.x - x) / d, uy = (b.y - y) / d, f = (1 - 0.55 * d / (R + b.r)) * (h25 && !b.colo ? s25Cover(x, y, b.x, b.y, s25BugMid(b), bz) : 1);
    damageAlien(b, SF.bug * f, ux * 900, uy * 900, false, 4); if (b.doom > 0) b.doom = b.doomMax = b.doom + d / 900; // the next one goes later the further off it is
    if (b.hp > 0) { if (fire) b.burn = Math.max(b.burn || 0, 2.5); if (b.r < 19 && !b.colo) { b.stag = Math.max(b.stag || 0, 0.4); if (!h25) { const m = 420 * f * Math.min(1, 13 / b.r); b.vx += ux * m; b.vy += uy * m; } } } }
  if (h25) blastLift(x, y, R); // 2.5D: what lived is thrown through the air
  // you
  const p = G.player, dome = G.shields.some(s => d2(p.x, p.y, s.x, s.y) < s.r * s.r && d2(x, y, s.x, s.y) >= s.r * s.r);
  if (!p.dead && p.dropT <= 0 && !dome && !G.tut) { const d = Math.hypot(p.x - x, p.y - y) || 1;
    if (d < R + p.r) {
      const low = p.diveT > 0 || p.proneT > 0 || p.jumpT > 0, dealt = SF.dmg * (1 - 0.7 * Math.pow(d / (R + p.r), 1.6)) * (low ? 0.5 : 1) * (armourHas('lining') ? 0.5 : 1) * (h25 ? s25Cover(x, y, p.x, p.y, s25PlayerMid(p), bz) : 1), hp0 = p.hp;
      hurtPlayer(dealt, false, x, y, SF.cause); G.stat.bile = Math.max(G.stat.bile, 0.9);
      if (!p.dead && !p.mech && !p.car && !p.emp) { p.vx += (p.x - x) / d * 260; p.vy += (p.y - y) / d * 260;
        if (dealt >= 20 && hp0 - p.hp >= 8 && !low && !armourHas('lining')) { p.ragT = 0.5; p.ragAng = p.ang; p.rvx = (p.x - x) / d * 420; p.rvy = (p.y - y) / d * 420; p.spin = (Math.random() < 0.5 ? -1 : 1) * rand(9, 16); p.ragLand = 1; } // off your feet, as with any blast close by
        injHit(hp0 - p.hp, 'blast', d < R * 0.4); }
    } }
  walkerBlast(x, y, R, 90); roverBlast(x, y, R, 90); empBlast(x, y, R, 90);
  if (w.evac) for (const c of w.evac.cols) if (c.st === 'run') { const d = Math.hypot(c.x - x, c.y - y); if (d < R + c.r) hurtCol(c, 40 * (1 - 0.6 * d / (R + c.r)), 'bug'); else if (d < R + 120) { c.scare = Math.max(c.scare, 0.9); c.calm = 3; } }
  // what stays on the ground
  if (fire) G.fires.push({ x, y, r: 46, life: 3, max: 3, src: 'Sforzando fire' });
  else { G.puddles.push({ x, y, r: 36, life: 3.2, max: 3.2 }); for (let i = 0, a0 = Math.random() * TAU; i < 2; i++) { const q = a0 + i * 2.6 + rand(-0.4, 0.4), d = rand(44, 62); G.puddles.push({ x: x + Math.cos(q) * d, y: y + Math.sin(q) * d, r: rand(15, 21), life: rand(1.8, 2.6), max: 2.6 }); } }
  G.ally = prior; SF.chain = was; SF.mine = wasMine;
}

/* ---------- looks of the burst: a splash of glowing bile, not a fireball ---------- */
function sfSpurt(a) { // jets of vapour from the stretched skin
  const an = Math.random() * TAU, h = V25.on ? 26 : 0; const q = part(a.x + Math.cos(an) * 10, a.y + Math.sin(an) * 10 - h, Math.cos(an) * rand(40, 90), Math.sin(an) * rand(40, 90) - 20, rand(0.25, 0.45), rand(2.5, 4), 'rgba(196,200,70,.45)', 0.9, 12); q.kind = 3; }
const SF_COL = [[232, 222, 74], [196, 208, 52], [206, 160, 34], [150, 172, 40]];
function sfFx(x, y, z, fire) {
  const pl = G.player, pd = Math.hypot(pl.x - x, pl.y - y) || 1, near = clamp(1.2 - pd / 800, 0.1, 1.2), R = SF.r, ld = clamp(1.3 - G.booms.length * 0.15, 0.4, 1), N = n => Math.max(1, Math.round(n * ld)), K = SAVE.controls.blast == null ? 1 : SAVE.controls.blast, F = K * (SAVE.acc.flash == null ? 1 : SAVE.acc.flash);
  AU.play('boom', 0, x, y); AU.play(fire ? 'napalm' : 'gas', 0, x, y); AU.play('acid', 0, x, y);
  G.shake = Math.max(G.shake, 8 * near); G.kick.x = clamp(G.kick.x + (pl.x - x) / pd * 6 * near, -14, 14); G.kick.y = clamp(G.kick.y + (pl.y - y) / pd * 6 * near, -14, 14);
  if (fire) { fx2Kind('c'); blastFx(x, y, 62); } // the bile burns: the usual firestorm under the splash (r 62 also lights gas)
  if (fx25On()) sfFx25(x, y, z + 20, fire, N, F); else if (fx2On()) sfFx2(x, y, fire, N, F); else sfFx0(x, y, fire, N);
}
function sfFx25(x, y, h, fire, N, F) { // 2.5D (08f particles: x, y on the ground, h above it)
  fx25Ready(); const R = SF.r;
  { const q = fx25P(FX25_FLASH, x, y, h, 0, 0, 0, 0.1, R * 0.8, R * 1.25); q.tex = 'dot'; q.r = 240; q.g = 244; q.b = 120; q.a = 0.55 * F; q.fout = 0;
    const s = fx25P(FX25_GLOWG, x, y, 0, 0, 0, 0, 0.3, R * 0.35, R * 1.25); s.tex = 'ring'; s.r = 214; s.g = 226; s.b = 84; s.a = 0.6; s.fout = 0; s.ng = true; }
  fx25Light(x, y, h + 8, R * 3.4, 214, 220, 84, 2.1 * F, 0.3, true);
  // the splash: a crown of wet lobes that opens outward and falls back
  for (let i = 0, n = N(fire ? 10 : 22); i < n; i++) { const a = i * 2.4 + rand(-0.4, 0.4), el = i / n * 1.3, sp = rand(150, 330), c = SF_COL[i % 4], q = fx25Puff(x, y, h, Math.cos(a) * Math.cos(el) * sp, Math.sin(a) * Math.cos(el) * sp, Math.sin(el) * sp + 30, rand(0.4, 0.75), rand(5, 9), rand(17, 30), c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0.85); q.drag = 4.2; q.grav = 180; q.fin = 0.01; q.fout = 0.15; q.spin = rand(-2, 2); q.sh = 0.3; }
  for (let i = 0, n = N(44); i < n; i++) { const a = Math.random() * TAU, sp = rand(90, 420), c = SF_COL[i % 4], q = fx25P(FX25_DROP, x, y, h, Math.cos(a) * sp, Math.sin(a) * sp, rand(60, 330), 1.8, rand(1.3, 3.4), 1.2); q.r = c[0]; q.g = c[1]; q.b = c[2]; q.a = 0.95; q.grav = 640; q.str = rand(0.022, 0.05); q.drag = 0.8; q.fout = 0.9; q.splat = i % 2 ? rand(4, 12) : 0; }
  // skin and shell
  for (let i = 0, n = N(13); i < n; i++) { const a = Math.random() * TAU, sp = rand(60, 230), k = i % 3 === 0, q = fx25P(FX25_ROCK, x, y, h, Math.cos(a) * sp, Math.sin(a) * sp, rand(160, 380), rand(1.8, 3), 0, 0); q.s0 = q.s1 = k ? rand(3.4, 5.2) : rand(2, 3.6); q.grav = 760; q.spin = rand(-12, 12); q.fout = 0.85; q.hot = 0; q.r = k ? 74 : 150; q.g = k ? 40 : 132; q.b = k ? 28 : 48; }
  // vapour that hangs a moment, and the stain
  for (let i = 0, n = N(9); i < n; i++) { const a = i * 2.4, q = fx25Puff(x + Math.cos(a) * 18, y + Math.sin(a) * 18, 10 + i * 2, Math.cos(a) * rand(40, 90), Math.sin(a) * rand(40, 90), rand(6, 26), rand(1, 1.8), 14, rand(34, 50), 150, 154, 82, 0.3); q.drag = 2.6; q.wind = 1; q.rise = 8; q.fin = 0.1; q.fout = 0.2; q.delay = 0.05; }
  for (let i = 0, n = 8; i < n; i++) { const a = i / n * TAU + rand(-0.3, 0.3), d = i ? rand(26, 84) : 0, c = SF_COL[(i + 1) % 4], q = fx25Splat(x + Math.cos(a) * d, y + Math.sin(a) * d, i ? rand(12, 26) : 54, c[0] * 0.6, c[1] * 0.56, c[2] * 0.5, 14); q.s0 = 8; q.fin = 0.1; q.delay = d / 600; q.cool = 4; }
}
function sfFx2(x, y, fire, N, F) { // top-down on the GPU renderer (08e)
  const T = FX2.tex, R = SF.r;
  { const q = fx2(T.light_01, x, y, 0, 0, 0.1, R * 0.7, R * 1.1, 1, 226, 232, 96, 0.5 * F); q.fout = 0; q.ng = true; const s = fx2(T.circle_05, x, y, 0, 0, 0.24, R * 0.4, R * 1.9, 1, 190, 206, 70, 0.28); s.fout = 0; s.rot = 0; s.ng = true; }
  addLight(x, y, R * 3, '214,220,84', 0.28, 0.5 * F, true, 0.25); // dim in the glow map, or the bloom hides the splash
  for (let i = 0, n = N(fire ? 8 : 18); i < n; i++) { const a = i * 2.4, sp = rand(130, 300), c = SF_COL[i % 4], q = fx2(fx2Pick(FX2_SMOKE), x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.45, 0.8), 12, rand(30, 48), 0, c[0] * 0.8, c[1] * 0.8, c[2] * 0.7, 0.95); q.drag = 4.4; q.fout = 0.12; q.spin = rand(-2, 2); }
  for (let i = 0, n = N(50); i < n; i++) { const a = Math.random() * TAU, sp = rand(160, 560), c = SF_COL[i % 4], q = fx2(T.trace_01, x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.25, 0.5), rand(1.6, 3), 1, 0, c[0], c[1], c[2], 0.95); q.drag = 3.4; q.str = 0.05; q.fout = 0.5; }
  for (let i = 0, n = N(12); i < n; i++) { const a = Math.random() * TAU, sp = rand(60, 210), k = i % 3 === 0, q = fx2(T['dirt_0' + (1 + i % 3)], x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.4, 2.4), rand(4, 7), rand(4, 7), 0, k ? 74 : 140, k ? 40 : 124, k ? 28 : 44, 1); q.h = 2; q.vh = rand(180, 360); q.grav = 900; q.spin = rand(-9, 9); q.fout = 0.8; }
  for (let i = 0; i < 11; i++) { const a = Math.random() * TAU, d = i ? rand(20, 84) : 0, s = i ? rand(12, 28) : 50, c = SF_COL[(i + 1) % 4], q = fx2(T['dirt_0' + (1 + i % 3)], x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0, 13, s * 0.4, s, 0, c[0] * 0.6, c[1] * 0.56, c[2] * 0.5, 0.85); q.under = true; q.fin = 0.03; q.fout = 0.7; q.delay = d / 600; }
}
function sfFx0(x, y, fire, N) { // Canvas 2D and low graphics
  const R = SF.r; G.booms.push({ x, y, r: 58, t: 0, max: 0.4, color: '214,222,84' }); addLight(x, y, R * 3, '214,220,84', 0.3, 0.9, true);
  for (let i = 0, n = N(16); i < n; i++) { const a = i * 2.4, sp = rand(120, 280), q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.4, 0.7), 8, i & 1 ? 'rgba(206,210,64,.6)' : 'rgba(200,150,40,.55)', 0.88, 34); q.kind = 3; q.ang = a; q.sp = rand(-2, 2); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rand(-0.3, 0.3); ichor(x, y, Math.cos(a), Math.sin(a), 7, i & 1 ? '#d2c834' : '#c08a1e', 300); }
  for (let i = 0, n = N(12); i < n; i++) { const a = Math.random() * TAU, sp = rand(60, 200), q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.2, 1.8), rand(2, 3.6), i % 3 ? '#8c7a2c' : '#4a281c', 0.985); q.kind = 1; q.h = 2; q.vh = rand(160, 320); }
  decal(x, y, 46, 'rgba(176,170,40,.4)', 1); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + rand(-0.4, 0.4), d = rand(36, 76); decal(x + Math.cos(a) * d, y + Math.sin(a) * d, rand(9, 18), 'rgba(176,160,40,.4)', 1); }
}

/* ---------- warning on the ground: how far the burst will reach, filling up while it swells ---------- */
function sfGround(vis) {
  for (const a of G.aliens) { if (!(a.sw > 0) || !a.d.sp || a.d.sp.id !== 'sforza' || (a.state !== 1 && !(a.doom > 0.02)) || !vis(a.x, a.y, SF.r)) continue;
    const u = a.doom > 0 ? 1 - a.doom / a.doomMax : clamp(1 - a.stT / SF.brace, 0, 1), k = Math.min(1, u * 6), R = SF.r, ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * k * 0.26; ctx.fillStyle = '#e8b024'; ctx.beginPath(); ctx.arc(a.x, a.y, R * (0.25 + 0.75 * u), 0, TAU); ctx.fill();
    ctx.globalAlpha = ga * k * (0.55 + 0.35 * Math.sin(a.sfP)); ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, R, 0, TAU); ctx.stroke(); ctx.globalAlpha = ga; }
}
/* the sac lights the ground round it, faintly from afar and hard once it swells */
function sfLights(L, E, vis) {
  for (const a of G.aliens) { if (!a.d.sp || a.d.sp.id !== 'sforza' || a.emerge > 0 || !vis(a.x, a.y, 200)) continue;
    const pu = 0.5 + 0.5 * Math.sin(a.sfP), k = 0.16 + 0.3 * a.sfG * (0.6 + 0.4 * pu) + a.sw * (0.35 + 0.3 * pu), z = (V25.on ? (a.z || 0) + 22 : 0) * (V25.on ? V25.KZ / V25.KY : 0), ry = a.y - z, rx = a.x - Math.cos(a.ang) * 6;
    L(a.x, a.y, 70 + 90 * a.sw + 30 * a.sfG, '222,206,80', Math.min(0.8, k)); E(rx, ry, (16 + 12 * a.sw) * (1 + 0.08 * pu), '214,206,70', Math.min(0.75, k * 0.7)); }
}
