/* ===================== main objective 'drill' (mission 9, Deep Bore) =====================
   A drill rig bores 900 m down to a brood gallery. E at the rig starts it; then it runs through three depths (DRILL.LAYERS), each with its
   own trouble, while the Swarm digs up around it (fissures: 4-5 s of warning on the ground, a blast there buries half of them) and goes for
   the rig, its two coolant pumps and its generator (MX.siege). Between depths the soldier picks one of three upgrades standing round the rig.
   At 900 m it breaks through: quiet, then a last rush; he hooks a payload on (arrow code), holds the rig while the winch lowers it
   (DRILL.LOWER s, only while he stays within DRILL.HOLD), and has DRILL.FUSE seconds to run clear.

   w.drill = D (06f-plan: gen writes positions, start resets everything below them)
     D.st     idle -> run <-> stop (upgrade) -> quiet -> payload (D.low 0..1 = how far down it is) -> armed -> done
     D.m      metres; D.ph depth index 0..2; D.k factor the drill runs at right now, D.why = why it stands still
     D.heat   0..1, rises while a pump is down; at 1 the drill waits until it is cool. D.press 0..1 (depth 3): vent it or it bursts
     D.jam, D.dark (no power), D.brk (broken down), D.vent (s the drill is off after venting)
     D.job    what the soldier is working on: { k, o, t, T }; it runs while he stays close, he can shoot meanwhile
     D.fis    fissures; D.sats = pump A, pump B, generator, each with a siege target .T; D.T = the rig's own
   Rules that keep it fair: breakdowns are counted (DRILL.SPARE by difficulty; one more loses the mission), but while the soldier is dead,
   in his pod or out of DRILL.NEAR the drill idles, damage is a third and nothing can break. After the breakthrough nothing can be lost.
   Drawing: the rig, pumps and generator are built from shaded boxes, cylinders and beams (dkBox, dkCyl, dkBeam) and baked once per planet
   and view into canvases; the block, pipe, lamps and flow are drawn live. One projection serves both views: height goes up the screen by
   DK.LZ (2.5D: the camera's own; top-down: the slight lean the painted towers have). */
const DRILL = {
  R: 50, NEAR: 640, FUSE: 12, LOWER: 16, HOLD: 230, BLAST: 330, HP: 2600, SPARE: [3, 2, 2, 1], BREAK: 1.25, // R: the solid deck; BREAK s without damage after a restart
  LAYERS: [
    { name: 'ICE', to: 250, dur: 72, col: '#8fd0ff', type: ['skitter', 'skitter', 'skitter', 'hunter'], n: 4, plan: [[0.05, 'wave'], [0.2, 'pump'], [0.36, 'wave'], [0.56, 'pump'], [0.7, 'wave'], [0.9, 'wave']] },
    { name: 'BASALT', to: 580, dur: 80, col: '#c09a7a', type: ['skitter', 'skitter', 'hunter', 'spitter', 'skitter'], n: 5, heavy: 'brute', plan: [[0.05, 'wave'], [0.17, 'jam'], [0.36, 'wave2'], [0.5, 'pump'], [0.62, 'jam'], [0.7, 'wave'], [0.86, 'wave2']] },
    { name: 'BROOD ROCK', to: 900, dur: 82, col: '#ff8a5a', type: ['skitter', 'hunter', 'skitter', 'spitter', 'hunter'], n: 5, heavy: 'charger', plan: [[0.05, 'wave2'], [0.22, 'dark'], [0.4, 'wave2'], [0.55, 'pump'], [0.66, 'jam'], [0.72, 'wave2'], [0.9, 'wave']] },
  ],
  UP: {
    plate: { name: 'PLATING', tip: '+50% rig armour', col: '#9ac4e8' },
    gun: { name: 'SENTRY', tip: 'A gun on the deck', col: '#7dff8a' },
    cool: { name: 'COOLANT', tip: 'Heats half as fast', col: '#5ae0ff' },
    ring: { name: 'STEAM RING', tip: 'Vents wider, harder', col: '#f0f4f8' },
    power: { name: 'BATTERY', tip: 'The power never fails', col: '#ffd23c' },
  },
};
const dkTotal = 900, dkSpare = () => DRILL.SPARE[clamp(G.diffIdx | 0, 0, 3)];
const dkNear = (o, p, r) => d2(o.x, o.y, p.x, p.y) < r * r;

/* ---------- world ---------- */
function dkGen(w, level, c) {
  const score = s => { let m = 1e9; for (const n of w.nests) m = Math.min(m, Math.hypot(n.x - s.x, n.y - s.y)); return Math.min(m, 900) + Math.min(700, Math.hypot(w.start.x - s.x, w.start.y - s.y) * 0.4) - Math.max(0, 900 - Math.hypot(w.extract.x - s.x, w.extract.y - s.y)); };
  const s = c.slots.slice().sort((a, b) => score(b) - score(a))[0], base = c.rnd() * TAU, sats = [], R = [215, 300, 255];
  for (let k = 0; k < 3; k++) { // pump A, pump B, generator: a third of the way round from each other, a straight walk from the rig
    let best = null;
    for (let i = 0; i < 240 && !best; i++) {
      const a = base + k * TAU / 3 + (c.rnd() - 0.5) * (0.5 + i * 0.012), d = R[k] + (c.rnd() - 0.5) * (30 + i * 0.5), x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (d > 150 && c.clear(x, y, 44) && segClear(w, s.x, s.y, x, y, 16) && !sats.some(q => d2(q.x, q.y, x, y) < 200 * 200) && !w.nests.some(n => d2(n.x, n.y, x, y) < 300 * 300)) best = { x, y };
    }
    best = best || { x: s.x + Math.cos(base + k * TAU / 3) * 160, y: s.y + Math.sin(base + k * TAU / 3) * 160 }; // the slot itself is clear 170 round
    sats.push({ id: 'AB'[k] || 'G', pump: k < 2, x: best.x, y: best.y, r: 17, bend: (c.rnd() - 0.5) * 70 });
  }
  w.drill = { x: s.x, y: s.y, sats };
}

/* ---------- mission start ---------- */
function dkStart(w) {
  dkIcons();
  const D = w.drill;
  Object.assign(D, { st: 'idle', m: 0, ph: 0, step: 0, k: 0, why: '', heat: 0, hot: false, press: 0, jam: false, dark: true, brk: false, vent: 0, used: 0, spare: dkSpare(), safe: 0,
    job: null, fis: [], ups: [], offer: null, stopT: 0, waveT: 0, stall: 0, t: 0, seen: false, spin: 0, pullT: 0, soundT: 0, thud: 0, flash: 0, wait: '', away: false, fall: 0, blastT: -1, rings: [], pay: null, low: 0, scars: null, warnP: false, left: 0, breakT: 0, mark: 0, sentAt: 0 });
  D.T = dkTarget(D, DRILL.R - 2, DRILL.HP, () => dkBreak(D)); D.T.dead = true; // nobody bothers with it before it runs
  for (const s of D.sats) { s.down = false; s.flash = 0; s.T = dkTarget(D, s.r + 2, 260, () => dkFail(D, s, true), s); s.T.dead = true; s.path = null; }
}
function dkTarget(D, r, hp, zero, s) {
  const o = s || D, T = { x: o.x, y: o.y, r, hp, max: hp, dead: false, hurt(dmg) {
    if (T.dead || D.st !== 'run') return;
    if (!s && D.safe > 0) return;
    T.hp -= dmg * (D.away ? 0.33 : 1); o.flash = 0.12;
    if (Math.random() < 0.35) AU.play('metalhit', 0, o.x, o.y);
    if (T.hp <= 0) { if (D.away) T.hp = 1; else { T.hp = 0; zero(); } } // never while he is in the pod
  } };
  MX.siege.push(T); return T;
}

/* ---------- things that go wrong, and putting them right ---------- */
function dkFail(D, s, byBugs) { // a pump stops, or the power goes
  if (s.pump ? s.down : D.dark) return;
  s.T.dead = true;
  if (s.pump) { s.down = true; msg('Coolant pump ' + s.id + (byBugs ? ' wrecked' : ' failed') + ': restart it', '#7fd8ff'); }
  else if (D.ups.includes('power')) { s.T.hp = 1; s.T.dead = false; return; }
  else { D.dark = true; msg('Power out: restart the generator, or light the rig with a flare', '#ffd23c'); }
  AU.play('alarm'); AU.play(s.pump ? 'overheat' : 'shielddown', 0, s.x, s.y);
  dkPuff(s.x, s.y, 20, 6, 'rgba(70,72,76,.5)');
}
function dkBreak(D) {
  D.brk = true; D.T.dead = true; D.used++; D.job = null;
  G.shake = Math.max(G.shake, 9); AU.play('boom', 0, D.x, D.y); AU.play('alarm');
  addLight(D.x, D.y, 420, '255,150,70', 0.5, 1); burst(D.x, D.y, 26, '#ffb060', 220, 0.7, 3);
  dkPuff(D.x, D.y, 60, 14, 'rgba(40,38,38,.6)');
  D.left = D.spare - D.used;
  if (D.left < 0) {
    if (G.result == null) { G.result = 'lose'; G.failWhy = 'The drill rig was destroyed'; G.overT = 3.5; msg('Drill rig destroyed. Mission failed', '#ff6b5a'); AU.play('lose'); }
    return;
  }
  msg('Rig broken down: get to it and restart it', '#ff6b5a');
  if (D.used === 1) storyLine('Varga: "She\'ll take a beating, not a habit of beatings. Get her turning again."');
  else if (!D.left) storyLine('Oath Actual: "One more breakdown and that shaft becomes her grave."');
}
function dkVent(D, burstOut) { // steam out of the deck: scalds what stands close, and the drill stands still a while
  const ring = D.ups.includes('ring'), R = burstOut ? 130 : ring ? 290 : 205, dmg = burstOut ? 10 : ring ? 95 : 60;
  D.vent = burstOut ? 7 : 3.2; D.press = 0; D.warnP = false; D.rings.push({ r: R, t: 0 });
  AU.play('vent', 0, D.x, D.y); AU.play('gas', 0, D.x, D.y); G.shake = Math.max(G.shake, burstOut ? 10 : 5);
  const hit = []; queryAliens(D.x, D.y, R + 30); for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp > 0 && !a.under && dkNear(a, D, R + a.r)) hit.push(a); }
  for (const a of hit) { const l = Math.hypot(a.x - D.x, a.y - D.y) || 1; if (!tdHeavy(a)) a.stun = Math.max(a.stun || 0, burstOut ? 0.6 : 1.8); damageAlien(a, dmg, (a.x - D.x) / l * 420, (a.y - D.y) / l * 420, false); }
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, v = R * rand(0.9, 1.5), q = part(D.x + Math.cos(a) * 44, D.y + Math.sin(a) * 44 + dkLift(D, 14), Math.cos(a) * v, Math.sin(a) * v, rand(0.7, 1.3), rand(10, 18), 'rgba(226,236,242,.34)', 0.955, 34); q.kind = 3; }
  if (burstOut) { D.T.hp = Math.max(1, D.T.hp - D.T.max * 0.15); D.flash = 0.3; AU.play('crash', 1, D.x, D.y); msg('Pressure burst: the rig took damage. Vent earlier', '#ff8a6a'); }
  else if (hit.length >= 4) msg('Scalded ' + hit.length, '#dfe8f0');
}
function dkUnjam(D, how) {
  if (!D.jam) return; D.jam = false; AU.play('ram', 1, D.x, D.y); AU.play('spinup', 0, D.x, D.y); G.shake = Math.max(G.shake, 6);
  msg(how ? 'The blast knocked the bit loose' : 'Bit free', '#7dff8a'); if (D.job && D.job.k === 'jam') D.job = null;
}
/* what E does for the soldier where he stands: { k, o, label } or null. The same thing feeds the prompt, the key and the test bot. */
function dkUse(D, p) {
  if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.termPanel || G.result != null) return null;
  const at = dkNear(D, p, DRILL.R + 46), busy = D.job && D.job.k !== 'repair';
  if (busy) return null;
  if (D.st === 'idle') return at ? { k: 'start', o: D, label: 'START THE DRILL' } : null;
  if (D.st === 'payload') return at && !D.pay.unlocked ? { k: 'pay', o: D, label: 'HOOK THE PAYLOAD ON' } : null;
  if (D.st === 'stop' && D.offer) { let b = null, bd = 46 * 46; for (const q of D.offer) { const d = d2(q.x, q.y, p.x, p.y); if (d < bd) { bd = d; b = q; } } return b ? { k: 'pick', o: b, label: 'FIT ' + DRILL.UP[b.id].name } : null; }
  if (D.st !== 'run') return null;
  for (const s of D.sats) if (dkNear(s, p, 50)) {
    if (s.pump && s.down) return { k: 'sat', o: s, label: 'RESTART PUMP ' + s.id };
    if (!s.pump && D.dark) return { k: 'sat', o: s, label: 'RESTART THE GENERATOR' };
    if (s.T.hp < s.T.max * 0.7) return { k: 'patch', o: s, label: 'PATCH IT UP' };
  }
  if (!at) return null;
  if (D.brk) return { k: 'fix', o: D, label: 'RESTART THE RIG' };
  if (D.jam) return { k: 'jam', o: D, label: 'PULL THE BIT FREE' };
  if (D.press >= 0.3) return { k: 'vent', o: D, label: 'VENT THE STEAM' };
  if (D.T.hp < D.T.max * 0.93 && !D.job) return { k: 'repair', o: D, label: 'REPAIR THE RIG' };
  return null;
}
const DK_JOB = { sat: [2.2, 'RESTARTING'], patch: [1.6, 'PATCHING'], fix: [3.5, 'RESTARTING'], jam: [4.5, 'PULLING THE BIT'], repair: [0, 'REPAIRING'] };
function dkInteract(w, p) {
  const D = w.drill, u = dkUse(D, p); if (!u) return false;
  if (u.k === 'start') dkBegin(D);
  else if (u.k === 'pick') dkPick(D, u.o.id);
  else if (u.k === 'pay') { D.pay.x = D.x; D.pay.y = D.y; return mxPanel(D.pay); }
  else if (u.k === 'vent') dkVent(D);
  else { D.job = { k: u.k, o: u.o, t: 0, T: DK_JOB[u.k][0] }; AU.play('empmount', 0, u.o.x, u.o.y); }
  return true;
}
function dkJob(D, dt, p, alive) {
  const J = D.job; if (!J) return;
  if (!alive || p.mech || p.car || !dkNear(J.o, p, J.o === D ? DRILL.R + 66 : 74) || (D.st !== 'run')) { D.job = null; if (alive && J.k !== 'repair') msg('Too far away: work stopped', '#ff9a6a'); return; }
  const b = J.t; J.t += dt; if ((b * 3 | 0) !== (J.t * 3 | 0)) { AU.play('acclip', 0, J.o.x, J.o.y); const q = J.o; sparkHit(q.x + rand(-12, 12), q.y + 10 + dkLift(q, 14), rand(-1, 1), 1, 3, 'a'); }
  if (J.k === 'repair') { D.T.hp = Math.min(D.T.max, D.T.hp + D.T.max * 0.055 * dt); if (D.T.hp >= D.T.max) { D.job = null; msg('Rig repaired', '#7dff8a'); AU.play('done'); } return; }
  if (J.t < J.T) return;
  D.job = null; AU.play('spinup', 0, J.o.x, J.o.y);
  if (J.k === 'jam') return dkUnjam(D);
  if (J.k === 'fix') { D.brk = false; D.T.dead = false; D.T.hp = D.T.max * 0.6; D.safe = 3; msg('Rig running again' + (D.left ? '' : ' · it will not survive another'), D.left ? '#7dff8a' : '#ffb21e'); AU.play('mechboot', 0, D.x, D.y); return; }
  const s = J.o; s.T.hp = s.T.max; s.T.dead = false;
  if (J.k === 'sat') { if (s.pump) { s.down = false; msg('Pump ' + s.id + ' running', '#7dff8a'); } else { D.dark = false; msg('Lights back on', '#7dff8a'); } AU.play('ready'); }
}
function dkBegin(D) {
  D.st = 'run'; D.T.dead = false; D.dark = false; D.step = 0; D.pullT = 1.6; for (const s of D.sats) s.T.dead = false;
  msg('Drill running: keep it alive to 900 m', '#ffd23c'); AU.play('mechboot', 0, D.x, D.y); AU.play('alarm'); G.shake = Math.max(G.shake, 6);
  storyLine('Oath Actual: "Something under this ice is singing to its young. Nine hundred metres."');
}

/* ---------- upgrades between depths ---------- */
function dkStop(D) {
  D.st = 'stop'; D.stopT = 22; D.job = null; D.jam = false; D.press = 0; D.heat = 0;
  for (const s of D.sats) if (s.pump ? !s.down : !D.dark) s.T.hp = s.T.max;
  const ids = (D.ph === 0 ? ['plate', 'gun', 'cool'] : ['gun', 'plate', 'ring', 'power']).filter(id => !D.ups.includes(id)).slice(0, 3);
  D.offer = ids.map((id, i) => { const a = Math.PI / 2 + (1 - i) * 0.85, q = { id, x: D.x + Math.cos(a) * 106, y: D.y + Math.sin(a) * 106 }; return q; });
  msg(DRILL.LAYERS[D.ph].name + ' is through. Pick one upgrade at the rig', '#ffd23c'); AU.play('sting');
  storyLine(D.ph === 0 ? 'Varga: "Ice is done, rock is next. Bolt something useful on while she cools."' : 'Oath Actual: "The rock below is warm, and it has a pulse. Last fitting, choose well."');
}
function dkPick(D, id) {
  D.ups.push(id); D.offer = null; D.st = 'run'; D.ph++; D.step = 0; D.safe = 2; D.pullT = 1.4; AU.play('deploy', 0, D.x, D.y); AU.play('spinup', 0, D.x, D.y);
  if (id === 'plate') { D.T.max *= 1.5; }
  D.T.hp = Math.min(D.T.max, Math.max(D.T.hp + D.T.max * 0.35, D.T.max * 0.6)); // the crew patches her up on the way
  if (id === 'gun') { const q = missionSpot(G.world, D.x - 66, D.y + 52, 14); G.turrets.push({ type: 'sentry', x: q.x, y: q.y, ang: 0, ammo: 460, maxAmmo: 460, life: 400, maxLife: 400, fireT: 1, target: null, retarget: 0, losT: 0, ringT: 3, warned: false }); }
  const p = G.player; if (!p.dead) { replenish(p, 1); p.nades = Math.max(p.nades, Math.min(maxNades(), p.nades + 3)); p.stims = Math.max(p.stims, Math.min(maxStims(), p.stims + 2)); p.hp = Math.max(p.hp, 100); } // the rig's locker
  G.lives++;
  msg(DRILL.UP[id].name + ' fitted · ammo, stims and one more reinforcement', '#7dff8a');
}

/* ---------- where the Swarm digs up ---------- */
function dkFissure(D, a, n, types, warn, to) {
  const w = G.world, p = G.player; let x = 0, y = 0, ok = false;
  for (let i = 0; i < 40 && !ok; i++) {
    const b = a + (Math.random() - 0.5) * (0.4 + i * 0.12), d = rand(270, 400);
    x = D.x + Math.cos(b) * d; y = D.y + Math.sin(b) * d;
    ok = freeSpot(x, y, 34) && !dkNear({ x, y }, p, 150) && !D.sats.some(s => dkNear(s, { x, y }, 95)) && !D.fis.some(f => dkNear(f, { x, y }, 130)) && !dkNear({ x, y }, w.start, 200);
  }
  if (!ok) return null;
  const cr = []; for (let k = 0; k < 9; k++) { let b = k / 9 * TAU + rand(-0.25, 0.25), cx = 0, cy = 0; const l = [0, 0]; for (let j = 0; j < 4; j++) { b += rand(-0.5, 0.5); const s = rand(12, 24); cx += Math.cos(b) * s; cy += Math.sin(b) * s; l.push(cx, cy); } cr.push(l); }
  const f = { x, y, t: 0, warn, n: Math.max(2, Math.round(n)), out: 0, next: 0, types, to, cr, shut: false, seed: Math.random() * TAU };
  D.fis.push(f); AU.play('rumble', 0, x, y); G.shake = Math.max(G.shake, 4);
  return f;
}
function dkWave(D, two) {
  const Y = DRILL.LAYERS[D.ph], L = lvlScale(G.level), near = G.aliens.filter(a => a.hp > 0 && (a.siege || a.aggro) && dkNear(a, D, 900)).length;
  let n = (Y.n + L * 0.25) * G.diff.group * (D.away ? 0.5 : 1); if (near > 9) n *= near > 18 ? 0.35 : 0.6; // still busy with the last ones
  const a = D.lastA = (D.lastA == null ? Math.random() * TAU : D.lastA) + rand(1.6, 2.9), warn = D.ph ? 4.5 : 5, types = Y.type.slice();
  const f = dkFissure(D, a, two ? n * 0.65 : n, types, warn, 0);
  if (two) dkFissure(D, a + Math.PI + rand(-0.5, 0.5), n * 0.65, types, warn + 1.2, 1);
  if (f && Y.heavy && (two || G.diffIdx > 1)) f.heavy = Y.heavy;
  if (D.mark < 2) { D.mark++; msg('Tremor: they are digging up where the ground cracks', '#ff9a3a'); if (D.mark === 1) storyLine('Varga: "Ground splits, then they climb out. A grenade in the crack buries half of them."'); } else msg('Tremor!', '#ff9a3a');
  D.sentAt = G.t;
}
function dkFissures(D, dt) {
  for (let i = D.fis.length - 1; i >= 0; i--) {
    const f = D.fis[i]; f.t += dt;
    if (Math.random() < dt * 14) { const q = part(f.x + rand(-34, 34), f.y + rand(-34, 34), rand(-30, 30), rand(-30, 30), 0.8, rand(2, 3), G.world.pal.pebble || '#5a4a3a', 0.97); q.kind = 1; q.h = 1; q.vh = rand(90, 260); }
    if (f.t < f.warn) { if (f.warn - f.t < 1) G.shake = Math.max(G.shake, 2.5); continue; }
    f.next -= dt;
    if (f.next <= 0 && f.out < f.n) {
      f.next = 0.28; const type = f.heavy && f.out === 0 ? f.heavy : f.types[(Math.random() * f.types.length) | 0];
      const a = spawnAlien(type, f.x + rand(-22, 22), f.y + rand(-22, 22), true, true); f.out++;
      if (a) { a.emerge = 0.5; burst(a.x, a.y, 8, '#7a6a58', 110, 0.5, 3);
        if (f.out % 5 && D.st === 'run') { // most go for the machines, one in five for him
          let T = D.T, bd = d2(f.x, f.y, D.x, D.y); if (f.out % 5 > 2) for (const s of D.sats) { const d = d2(f.x, f.y, s.x, s.y); if (!s.T.dead && d < bd) { bd = d; T = s.T; } } siegeSend(T, [a]); } }
    }
    if (f.out >= f.n && f.t > f.warn + 0.28 * f.n + 0.8) { decal(f.x, f.y, 30, '', 4); D.fis.splice(i, 1); }
  }
}
function dkBlastAt(w, x, y, r) { // any explosion
  const D = w.drill;
  if (D.jam && d2(x, y, D.x, D.y) < (DRILL.R + 30 + r * 0.5) ** 2) dkUnjam(D, true);
  for (const f of D.fis) if (!f.shut && f.out < f.n && d2(x, y, f.x, f.y) < (r * 0.8 + 34) ** 2) { const left = f.n - f.out; f.shut = true; f.n = f.out + Math.floor(left / 2); f.heavy = null; msg('Tunnel caved in: ' + (left - Math.floor(left / 2)) + ' buried', '#7dff8a'); }
}

/* ---------- every frame ---------- */
function dkUpdate(w, dt, alive) {
  const D = w.drill, p = G.player; if (G.tut || !D.T) return;
  D.t += dt; D.flash = Math.max(0, D.flash - dt); for (const s of D.sats) s.flash = Math.max(0, s.flash - dt);
  for (let i = D.rings.length - 1; i >= 0; i--) { D.rings[i].t += dt; if (D.rings[i].t > 0.9) D.rings.splice(i, 1); }
  if (!D.seen && alive && dkNear(D, p, 720)) { D.seen = true; if (D.st === 'idle') msg('Drill rig ahead: start it when you are ready', '#ffd23c'); }
  if (D.st === 'done') { if (D.blastT >= 0) dkAfter(D, dt); return; }
  if (D.st === 'idle') return;
  if (G.hz && G.hz.k === 'tremor' && G.phase === 'obj') { G.hz.t = Math.max(G.hz.t, 20); } // the drill's own tremors are enough
  D.away = !alive || !dkNear(D, p, DRILL.NEAR);
  D.safe = Math.max(0, D.safe - dt);
  dkJob(D, dt, p, alive); dkFissures(D, dt);
  if (D.st === 'stop') { D.k = 0; if (alive) D.stopT -= dt; if (D.stopT <= 0) dkPick(D, D.offer[0].id); return; }
  if (D.st === 'run') { dkRun(D, dt, alive); return; }
  if (G.termPanel && G.termPanel.t === D.pay && (!alive || !dkNear(D, p, DRILL.R + 70))) G.termPanel = null;
  if (D.st === 'quiet') {
    const b = D.stopT; D.stopT -= dt;
    if (b > 1.8 && D.stopT <= 1.8) { AU.play('growl', 0, D.x, D.y); AU.play('roar', 0, D.x, D.y); G.shake = Math.max(G.shake, 16); msg('Something is coming up', '#ff6b5a'); dkPuff(D.x, D.y, 110, 20, 'rgba(120,120,126,.45)'); }
    if (D.stopT <= 0) dkRush(D);
  } else if (D.st === 'payload') {
    D.waveT -= dt; if (D.waveT <= 0 && !D.away) { D.waveT = 15 * G.diff.wave; dkFissure(D, Math.random() * TAU, 4 * G.diff.group, ['skitter', 'hunter'], 3.5); }
    if (D.pay.unlocked) {
      if (!D.low) { AU.play('tubedrop', 0, D.x, D.y); msg('Payload going down: hold the rig until it is in', '#ffd23c'); }
      const b = D.low; D.held = alive && dkNear(D, p, DRILL.HOLD); if (D.held || !D.low) D.low = Math.min(1, D.low + dt / DRILL.LOWER);
      if (D.held && (b * 8 | 0) !== (D.low * 8 | 0)) { AU.play('heavyservo', 0, D.x, D.y); G.shake = Math.max(G.shake, 3); }
    }
    if (D.low >= 1) { D.st = 'armed'; D.stopT = DRILL.FUSE; D.soundT = 0; AU.play('armed', 0, D.x, D.y); AU.play('siren'); msg('Payload is in: RUN. Get outside the ring', '#ff5a3c'); storyLine('Varga: "Nine hundred metres of fuse. Do not stop to look!"'); }
  } else if (D.st === 'armed') {
    D.stopT -= dt; D.soundT -= dt; G.shake = Math.max(G.shake, 1.5 + (1 - D.stopT / DRILL.FUSE) * 3);
    if (D.soundT <= 0) { D.soundT = D.stopT > 6 ? 1 : D.stopT > 2.5 ? 0.5 : 0.2; AU.play('chargetick', D.stopT < 3 ? 1 : 0, D.x, D.y); }
    if (D.stopT <= 0) dkBoom(D);
  }
}
function dkRun(D, dt, alive) {
  const Y = DRILL.LAYERS[D.ph], from = D.ph ? DRILL.LAYERS[D.ph - 1].to : 0, f = clamp((D.m - from) / (Y.to - from), 0, 1), down = D.sats.filter(s => s.pump && s.down).length;
  D.vent = Math.max(0, D.vent - dt); D.pullT = Math.max(0, D.pullT - dt);
  // heat: about 17 s from a stopped pump to a stopped drill
  if (!D.away) D.heat = clamp(D.heat + (down && !D.brk ? dt * down / 17 * (D.ups.includes('cool') ? 0.5 : 1) : -dt / 9), 0, 1);
  if (D.heat >= 1 && !D.hot) { D.hot = true; msg('Overheated: the drill waits for coolant', '#ff8a4a'); AU.play('overheat', 0, D.x, D.y); } else if (D.hot && D.heat < 0.55) D.hot = false;
  const lit = !D.dark || flareLit(D.x, D.y) > 0.2;
  D.why = D.brk ? 'brk' : D.away ? 'away' : D.jam ? 'jam' : D.vent > 0 ? 'vent' : D.hot ? 'hot' : D.pullT > 0 ? 'start' : lit ? '' : 'dark';
  const want = D.why && D.why !== 'dark' ? 0 : lit ? 1 : 0.35; D.k += (want - D.k) * Math.min(1, dt * 3); if (!want && D.k < 0.02) D.k = 0;
  const m0 = D.m; if (want) D.m = Math.min(Y.to, D.m + (Y.to - from) / Y.dur * want * dt);
  D.spin += D.k * dt * 9; D.stall = want < 1 ? D.stall + dt : 0;
  if (D.ph === 2 && !D.brk && !D.away && D.vent <= 0) {
    D.press += dt / 27 * (0.4 + 0.6 * want);
    if (D.press > 0.75 && !D.warnP) { D.warnP = true; AU.play('chargewarn', 0, D.x, D.y); msg('Pressure is high: vent it at the rig', '#ffb21e'); }
    if (D.press >= 1) dkVent(D, true);
  }
  // its voice and its shake: deeper is lower, rougher and stronger
  const p = G.player, dist = Math.hypot(p.x - D.x, p.y - D.y);
  if (D.k > 0.05) { AU.loop('engine', 0.55 * D.k, D.x, D.y); if (!p.car) AU.tune('engine', clamp(0.75 - D.ph * 0.18 + 0.12 * Math.sin(D.t * 0.7) + D.heat * 0.4, 0.05, 1)); G.shake = Math.max(G.shake, D.k * (0.7 + D.ph * 0.55) * clamp(1.3 - dist / 520, 0, 1)); }
  D.soundT -= dt; if (D.soundT <= 0) { D.soundT = rand(4, 7) - D.ph; if (D.k > 0.5) { AU.play(D.ph ? 'rumble' : 'heavyservo', 0, D.x, D.y); } if (D.jam) AU.play('fracture', 0, D.x, D.y); }
  dkSmoke(D, dt);
  // the depth's own list of trouble, one thing at a time
  const e = Y.plan[D.step];
  if (e && f >= e[0] && !D.away) {
    const free = !D.brk && !D.jam && !D.hot && !down && !(D.dark && D.ph === 2);
    if (e[1] === 'wave' || e[1] === 'wave2') { D.step++; dkWave(D, e[1] === 'wave2'); }
    else if (free) { D.step++; dkTrouble(D, e[1]); }
    else D.step++; // the bugs already saw to it
  }
  if (D.stall > 24 && G.t - D.sentAt > 24 * G.diff.wave && !D.away && !D.brk) dkWave(D); // standing still is no hiding place
  D.pullN = (D.pullN || 0) - dt; if (D.pullN <= 0) { D.pullN = 1; if (!D.T.dead) siegePull(D.T, 420, 4 + D.ph); }
  if (Math.floor(m0 / 100) !== Math.floor(D.m / 100)) AU.play('tick');
  if (D.m >= Y.to) { if (D.ph < 2) dkStop(D); else dkThrough(D); }
}
function dkTrouble(D, k) {
  const p = G.player;
  if (k === 'pump') { const q = D.sats.filter(s => s.pump).sort((a, b) => d2(b.x, b.y, p.x, p.y) - d2(a.x, a.y, p.x, p.y))[0]; dkFail(D, q); } // the one farther from him
  else if (k === 'dark') { dkFail(D, D.sats[2]); }
  else if (k === 'jam') { D.jam = true; D.job = null; msg('Bit jammed: grenade at the rig, or pull it free by hand', '#ffb21e'); AU.play('crash', 1, D.x, D.y); AU.play('alarm'); G.shake = Math.max(G.shake, 8); }
}

/* ---------- the end ---------- */
function dkThrough(D) {
  D.st = 'quiet'; D.stopT = 5; D.k = 0; D.job = null; D.press = 0; D.T.dead = true; for (const s of D.sats) s.T.dead = true; D.dark = false; D.jam = false; D.brk = false;
  D.fis.length = 0; D.pay = { x: D.x, y: D.y, code: mxCode(4), head: 'HOOK THE PAYLOAD ON', label: '', unlocked: false };
  AU.muffle(3.2); AU.play('tubedrop', 0, D.x, D.y); G.shake = Math.max(G.shake, 12); G.stop = Math.max(G.stop || 0, 0.12);
  msg('900 m. The bit is through', '#ffd23c'); storyLine('Oath Actual: "It is hollow. And it has stopped singing."');
}
function dkRush(D) {
  D.st = 'payload'; D.waveT = 16 * G.diff.wave;
  const L = lvlScale(G.level), n = (12 + L * 0.6) * G.diff.group, m = 4, a = Math.random() * TAU, S = ['skitter', 'skitter', 'hunter', 'spitter'];
  for (let k = 0; k < m; k++) { const f = dkFissure(D, a + k * TAU / m, n / m, S, 1.8 + k * 0.5); if (f && k < (G.diffIdx > 1 ? 2 : 1)) f.heavy = 'charger'; }
  D.scars = []; for (let k = 0; k < 11; k++) { let b = k / 11 * TAU + rand(-0.2, 0.2), x = Math.cos(b) * 40, y = Math.sin(b) * 40; const l = [x, y], len = rand(4, 8) | 0; for (let j = 0; j < len; j++) { b += rand(-0.35, 0.35); const s = rand(18, 34); x += Math.cos(b) * s; y += Math.sin(b) * s; l.push(x, y); } D.scars.push(l); }
  AU.play('siren'); msg('The ground is opening! Hook the payload on at the rig', '#ff6b5a');
  storyLine('Varga: "Everything that lived down there wants up. Feed them the bomb!"');
}
function dkBoom(D) {
  const p = G.player, B = DRILL.BLAST; D.st = 'done'; D.blastT = 0; D.fis.length = 0; D.rings.push({ r: B * 1.5, t: 0 });
  G.blastSrc = 'the Deep Bore payload'; fx2Kind('b'); explode(D.x, D.y, B, 6000, true); G.blastSrc = null;
  if (!p.dead && p.dropT <= 0 && G.result == null && dkNear(D, p, B + p.r)) { G.lastHit = 'the Deep Bore payload'; killPlayer(); }
  for (const a of G.aliens) { a.siege = null; if (a.hp > 0 && dkNear(a, D, 800) && !a.colo && a.type !== 'titan') a.stun = Math.max(a.stun || 0, 3); } // whatever is left reels
  G.booms.push({ x: D.x, y: D.y, r: B * 1.6, t: 0, max: 1.5 }, { x: D.x, y: D.y, r: B, t: 0, max: 1, color: '255,240,220' });
  addLight(D.x, D.y, 2000, '255,200,150', 1.3, 1.5); AU.play('nuke', 0, D.x, D.y); AU.muffle(1.6);
  G.flash = Math.max(G.flash || 0, 0.7); G.shake = Math.max(G.shake, 30);
  const w = G.world; for (const [x, y, rare] of [[86, 20, true], [-84, 26, false], [0, 92, false]]) { const q = missionSpot(w, D.x + x, D.y + y, 12); w.samples.push({ x: q.x, y: q.y, rare, taken: false }); }
  msg('Brood gallery collapsed! Samples thrown clear', '#ffb21e'); AU.play('sting');
  storyLine('Oath Actual: "The choir under the ice is silent. That was ten thousand voices."');
  if (G.phase === 'obj') grantBonus('nuke', 1);
  checkObjectives();
}
function dkAfter(D, dt) { // the chain of blasts along the cracks, then the tower goes over
  const b = D.blastT; D.blastT += dt; const t = D.blastT;
  if (t < 1.5) G.shake = Math.max(G.shake, 14 * (1 - t / 1.5) + 4);
  if (D.scars) for (let k = 0; k < D.scars.length; k++) { const at = 0.2 + k * 0.11; if (b < at && t >= at) { const l = D.scars[k], x = D.x + l[l.length - 2], y = D.y + l[l.length - 1]; blastFx(x, y, 60); AU.play('boom', 0, x, y); decal(x, y, 40, '', 4); } }
  if (t < 2.2 && Math.random() < dt * 40) { const q = part(D.x + rand(-26, 26), D.y + rand(-14, 14), rand(-60, 60), rand(-40, 40), rand(1, 1.8), rand(4, 8), '#5a4636', 0.985); q.kind = 1; q.h = 8; q.vh = rand(320, 620); }
  D.fall = clamp((t - 0.35) / 1.5, 0, 1);
  if (b < 1.85 && t >= 1.85) { AU.play('crash', 1, D.x, D.y); G.shake = Math.max(G.shake, 12); dkPuff(D.x + 110, D.y + 24, 80, 18, 'rgba(120,116,112,.5)'); }
  if (Math.random() < dt * 7) dkPuff(D.x, D.y, 22, 1, 'rgba(48,42,42,.5)', 26);
  if (t > 40) D.blastT = -1;
}

/* ---------- smoke ---------- */
const dkZ = z => V25.on ? v25Lift(z) : -z * DK.LZ; // world-y offset of something z high
const dkLift = (o, z) => V25.on ? v25Lift(groundZ(o.x, o.y) + z) : -z * DK.LZ;
function dkPuff(x, y, r, n, col, up) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = part(x + Math.cos(a) * r * Math.random(), y + Math.sin(a) * r * Math.random(), Math.cos(a) * 24, Math.sin(a) * 24 - (up || 10), rand(1.2, 2.4), rand(8, 15), col, 0.97, 16); q.kind = 3; } }
function dkSmoke(D, dt) {
  const hi = fxOn() ? 1 : 0.5;
  if (D.k > 0.1 && Math.random() < dt * 7 * D.k * hi) { const q = part(D.x - 41 + rand(-2, 2), D.y - 27 + dkLift(D, 78), rand(-6, 10), -rand(22, 40), rand(1.4, 2.2), rand(5, 8), 'rgba(34,33,36,.42)', 0.98, 14); q.kind = 3; }
  if (D.k > 0.1 && Math.random() < dt * 9 * D.k) { const a = Math.random() * TAU, q = part(D.x + Math.cos(a) * 12, D.y + 4 + Math.sin(a) * 8 + dkLift(D, 20), Math.cos(a) * 60, Math.sin(a) * 40 + 20, rand(0.6, 1), rand(1.6, 2.8), G.world.pal.pebble || '#6a5a4a', 0.97); q.kind = 1; q.h = 2; q.vh = rand(60, 170); }
  const st = Math.max(D.heat - 0.35, D.press - 0.4, 0); if (st > 0 && Math.random() < dt * 16 * st * hi) { const q = part(D.x + rand(-30, 30), D.y + 30 + dkLift(D, 20), rand(-14, 14), -rand(20, 50), rand(1, 1.8), rand(6, 11), 'rgba(228,236,242,.3)', 0.97, 22); q.kind = 3; }
  if ((D.brk || D.T.hp < D.T.max * 0.3) && Math.random() < dt * 9 * hi) { const q = part(D.x + rand(-24, 24), D.y + rand(-10, 20) + dkLift(D, 30), rand(-8, 8), -rand(24, 44), rand(1.6, 2.6), rand(7, 12), 'rgba(28,26,28,.55)', 0.98, 18); q.kind = 3; }
  for (const s of D.sats) if ((s.pump ? s.down : D.dark) && Math.random() < dt * 5 * hi) { const q = part(s.x + rand(-6, 6), s.y + dkLift(s, 22), rand(-6, 6), -rand(16, 30), rand(1.2, 2), rand(5, 8), 'rgba(60,60,64,.45)', 0.98, 14); q.kind = 3; }
}

/* ---------- text: cards, maps, briefing ---------- */
function dkIcons() {
  if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.drill) OBJ_ICON.drill = '<path d="M20 3h8l2 5h-3l9 26h-5l-1.500-5h-11L17 34h-5l9-26h-3zM24 13l-4 11h8z"/><path class="h" d="M8 34h32v4H8zM19 38h10l-5 9z"/>';
}
/* the one thing to do now, for the card: [text, seconds or null] */
function dkNow(D) {
  if (D.st === 'idle') return 'Start it at the rig · E';
  if (D.st === 'stop') return 'Pick one upgrade at the rig · ' + Math.ceil(D.stopT) + ' s';
  if (D.st === 'quiet') return 'Through…';
  if (D.st === 'payload') return !D.low ? 'Hook the payload on at the rig · E' : D.held ? 'Payload going down · hold the rig' : 'Winch stopped · get back to the rig';
  if (D.st === 'armed') return 'Run clear of the ring';
  if (D.brk) return 'Broken down · restart it at the rig';
  if (D.away) return G.player.dead || G.player.dropT > 0 ? 'Idling until you are back' : 'Idling · come back to the rig';
  if (D.jam) return 'Bit jammed · grenade or E at the rig';
  if (D.hot) return 'Overheated · needs both pumps';
  if (D.vent > 0) return 'Venting · ' + Math.ceil(D.vent) + ' s';
  if (D.dark && D.why === 'dark') return 'No power · drilling at a third';
  return 'Through ' + DRILL.LAYERS[D.ph].name.toLowerCase();
}
function dkCards(w, card) {
  const D = w.drill, bad = D.st === 'run' && D.why && D.why !== 'start' && D.why !== 'vent';
  if (D.st === 'done') return card('o ok', 'DEEP BORE', '✔');
  let h = card('o', 'DEEP BORE', Math.floor(D.m) + ' m', dkNow(D), D.m / dkTotal);
  if (D.st === 'idle') return h;
  if (D.st === 'payload' && D.low) return h + card('o sub' + (D.held ? '' : ' act'), 'PAYLOAD', Math.ceil((1 - D.low) * DRILL.LOWER) + ' s', D.held ? 'Then run' : 'It only moves while you are near', D.low);
  if (D.st === 'armed') { const s = Math.hypot(G.player.x - D.x, G.player.y - D.y) - DRILL.BLAST - G.player.r; return h + card('o sub act', 'PAYLOAD', Math.ceil(Math.max(0, D.stopT)) + ' s', s >= 0 ? 'You are clear' : 'Run ' + Math.ceil(-s / 10) + ' m farther out', D.stopT / DRILL.FUSE); }
  if (D.st === 'run' || D.st === 'stop') {
    const left = D.spare - D.used;
    h += card('o sub' + (D.brk || D.T.hp < D.T.max * 0.3 ? ' act' : ''), 'RIG ARMOUR', D.brk ? 'DOWN' : Math.ceil(D.T.hp / D.T.max * 100) + '%', left > 0 ? 'Survives ' + left + ' breakdown' + (left > 1 ? 's' : '') : 'Next breakdown ends the mission', D.T.hp / D.T.max);
  }
  if (D.st !== 'run') return h;
  const d = D.sats.filter(s => s.pump && s.down);
  if (d.length || D.heat > 0.05) h += card('o sub' + (d.length ? ' act' : ''), 'HEAT', Math.round(D.heat * 100) + '%', d.length ? 'Restart pump ' + d.map(s => s.id).join(' and ') : 'Cooling', D.heat);
  if (D.ph === 2) h += card('o sub' + (D.press > 0.7 ? ' act' : ''), 'PRESSURE', Math.round(D.press * 100) + '%', D.press >= 0.3 ? 'E at the rig vents it: scalds bugs, stops the drill' : 'Building', D.press);
  if (D.dark) h += card('o sub act', 'POWER OUT', '', 'Restart the generator, or throw a flare');
  return h;
}
function dkPoints(w, out) {
  const D = w.drill; if (D.st === 'done') return; const hot = D.st !== 'idle';
  if (G.phase === 'obj') out.push([D.x, D.y, D.st === 'armed' || D.brk ? '#ff4a2a' : '#ffb21e', D.st === 'armed' ? 'BLAST ' + Math.ceil(D.stopT) : D.brk ? 'RIG DOWN' : D.jam ? 'BIT JAMMED' : 'DRILL RIG', 2, 'drill']);
  if (!hot) return;
  for (const s of D.sats) if (s.pump ? s.down : D.dark && D.st === 'run') out.push([s.x, s.y, '#7fe0ff', s.pump ? 'PUMP ' + s.id + ' DOWN' : 'GENERATOR', 3, 'drillsat']);
  for (const f of D.fis) if (f.t < f.warn) out.push([f.x, f.y, '#ff7a2a', 'DIGGING UP', 1, 'drillfis']);
}
function dkMini(w, c, k, pulse, ox = 0, oy = 0) {
  const D = w.drill; if (D.st === 'done') return; c.save(); c.lineWidth = 1.2;
  for (const s of D.sats) { const bad = s.pump ? s.down : D.dark && D.st === 'run'; c.fillStyle = bad ? (pulse > 0.5 ? '#ff5a3c' : '#7fe0ff') : '#6a9aa8'; c.fillRect(ox + s.x * k - 1.8, oy + s.y * k - 1.8, 3.6, 3.6); }
  for (const f of D.fis) { c.strokeStyle = 'rgba(255,122,42,' + (0.5 + 0.5 * pulse) + ')'; c.beginPath(); c.arc(ox + f.x * k, oy + f.y * k, 3 + pulse * 2, 0, TAU); c.stroke(); }
  if (D.st === 'armed') { c.strokeStyle = 'rgba(255,60,30,' + (0.5 + 0.4 * pulse) + ')'; c.beginPath(); c.arc(ox + D.x * k, oy + D.y * k, DRILL.BLAST * k, 0, TAU); c.stroke(); }
  c.restore();
}

/* ===================== drawing ===================== */
const DK = { K: 4, KY: V25.KY, LZ: V25.on ? V25.KZ : 0.42, SUN: V25.on ? V25.SUN : [-0.44, -0.5, 0.74], art: null, key: '' };
const dkP = (x, y, z) => [x, y * DK.KY - z * DK.LZ]; // a point of a model in the upright frame at its foot
/* colours: a face with normal n of a thing painted col (r, g, b) */
function dkShade(c, n, k = 1) { const s = DK.SUN, d = Math.max(0, n[0] * s[0] + n[1] * s[1] + n[2] * s[2]), v = (0.42 + 0.78 * d) * k; return 'rgb(' + [0, 1, 2].map(i => Math.min(255, c[i] * v * [1.03, 1, 0.98][i] + [4, 6, 11][i] * k) | 0) + ')'; }
function dkQuad(g, pts) { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); }
function dkBox(g, x0, y0, z0, x1, y1, z1, col, o = {}) { // front and top face, edge light, darker toward the foot
  const a = dkP(x0, y1, z1), b = dkP(x1, y1, z1), c = dkP(x1, y1, z0), d = dkP(x0, y1, z0), e = dkP(x0, y0, z1), f = dkP(x1, y0, z1);
  const gr = g.createLinearGradient(0, a[1], 0, d[1]); gr.addColorStop(0, dkShade(col, [0, 1, 0], 1.12)); gr.addColorStop(1, dkShade(col, [0, 1, 0], 0.62)); g.fillStyle = gr; dkQuad(g, [a, b, c, d]); g.fill();
  const gx = g.createLinearGradient(a[0], 0, b[0], 0); gx.addColorStop(0, 'rgba(255,255,255,.07)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,.26)'); g.fillStyle = gx; dkQuad(g, [a, b, c, d]); g.fill();
  const gt = g.createLinearGradient(e[0], e[1], b[0], b[1]); gt.addColorStop(0, dkShade(col, [0, 0, 1], 1.12)); gt.addColorStop(1, dkShade(col, [0, 0, 1], 0.86)); g.fillStyle = gt; dkQuad(g, [e, f, b, a]); g.fill();
  g.strokeStyle = 'rgba(255,248,232,.34)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.strokeStyle = 'rgba(255,248,232,.18)'; g.beginPath(); g.moveTo(...a); g.lineTo(...e); g.lineTo(...f); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.moveTo(...d); g.lineTo(...c); g.lineTo(...b); g.lineTo(...f); g.stroke();
  if (o.panel) { g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.45; for (let x = x0 + o.panel; x < x1 - 1; x += o.panel) { const q = dkP(x, y1, z1), r = dkP(x, y1, z0); g.beginPath(); g.moveTo(...q); g.lineTo(...r); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(q[0] + 0.5, q[1]); g.lineTo(r[0] + 0.5, r[1]); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.28)'; } }
  if (o.vent) { const [vx, vz, vw, n] = o.vent; for (let i = 0; i < n; i++) { const q = dkP(vx, y1, vz - i * 2.2); g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(q[0], q[1], vw, 0.8); g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(q[0], q[1] + 0.8, vw, 0.3); } }
  if (o.snow) dkSnow(g, x0, y0, x1, y1, z1, o.snow);
}
function dkSnow(g, x0, y0, x1, y1, z, rnd) { // patches lying on a top face, thicker along the back
  g.save(); dkQuad(g, [dkP(x0, y0, z), dkP(x1, y0, z), dkP(x1, y1, z), dkP(x0, y1, z)]); g.clip(); const A = (x1 - x0) * (y1 - y0);
  for (let i = 0; i < 6 + A / 90; i++) { const u = rnd(), v = rnd() ** 1.7, q = dkP(x0 + u * (x1 - x0), y0 + v * (y1 - y0), z), r = 2 + rnd() * Math.min(9, Math.sqrt(A) * 0.22); g.fillStyle = 'rgba(214,226,238,' + (0.3 + rnd() * 0.35) + ')'; g.beginPath(); g.ellipse(q[0], q[1], r, r * 0.55 * DK.KY, 0, 0, TAU); g.fill(); }
  g.restore();
}
function dkCyl(g, x, y, r, z0, z1, col, o = {}) { // standing cylinder
  const t = dkP(x, y, z1), b = dkP(x, y, z0), ry = r * DK.KY, s = DK.SUN[0] < 0 ? 0.28 : 0.72, gr = g.createLinearGradient(x - r, 0, x + r, 0);
  gr.addColorStop(0, dkShade(col, [-0.9, 0.4, 0], 0.7)); gr.addColorStop(s, dkShade(col, [-0.5, 0.6, 0.4], 1.25)); gr.addColorStop(0.62, dkShade(col, [0.3, 0.9, 0], 0.85)); gr.addColorStop(1, dkShade(col, [1, 0, 0], 0.5));
  g.fillStyle = gr; g.beginPath(); g.moveTo(x - r, t[1]); g.lineTo(x - r, b[1]); g.ellipse(x, b[1], r, ry, 0, Math.PI, 0, true); g.lineTo(x + r, t[1]); g.closePath(); g.fill();
  for (const z of o.bands || []) { const q = dkP(x, y, z); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, q[1], r, ry, 0, 0, Math.PI); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 0.4; g.beginPath(); g.ellipse(x, q[1] - 0.8, r, ry, 0, 0, Math.PI); g.stroke(); }
  const gt = g.createLinearGradient(x - r, t[1] - ry, x + r, t[1] + ry); gt.addColorStop(0, dkShade(col, [0, 0, 1], 1.2)); gt.addColorStop(1, dkShade(col, [0, 0, 1], 0.75)); g.fillStyle = o.hole ? '#0c0d0f' : gt; g.beginPath(); g.ellipse(x, t[1], r, ry, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,250,236,.3)'; g.lineWidth = 0.5; g.beginPath(); g.ellipse(x, t[1], r, ry, 0, Math.PI * 0.6, Math.PI * 1.7); g.stroke();
  if (o.snow) { g.fillStyle = 'rgba(216,228,240,.6)'; g.beginPath(); g.ellipse(x - r * 0.1, t[1] - ry * 0.15, r * 0.7, ry * 0.55, 0.2, 0, TAU); g.fill(); }
}
function dkDrum(g, x0, x1, y, z, r, col, o = {}) { // cylinder lying along x
  const a = dkP(x0, y, z), h = r * Math.hypot(DK.KY, DK.LZ), gr = g.createLinearGradient(0, a[1] - h, 0, a[1] + h);
  gr.addColorStop(0, dkShade(col, [0, -0.4, 0.9], 0.85)); gr.addColorStop(0.28, dkShade(col, [0, 0, 1], 1.3)); gr.addColorStop(0.65, dkShade(col, [0, 1, 0], 1)); gr.addColorStop(1, dkShade(col, [0, 1, 0], 0.4));
  g.fillStyle = gr; g.beginPath(); g.ellipse(x0, a[1], h * 0.32, h, 0, Math.PI / 2, Math.PI * 1.5); g.lineTo(x1, a[1] - h); g.ellipse(x1, a[1], h * 0.32, h, 0, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
  for (const x of o.bands || []) { g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(x, a[1], h * 0.32, h, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 0.4; g.beginPath(); g.ellipse(x - 0.8, a[1], h * 0.32, h, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); }
}
/* beams: [x0, y0, z0, x1, y1, z1, width, colour]; drawn dark edge, body, lit edge. P = the projection (the fallen tower brings its own) */
function dkBeams(g, B, P = dkP, hot = 0) {
  for (let pass = 0; pass < 3; pass++) for (const b of B) {
    const p = P(b[0], b[1], b[2]), q = P(b[3], b[4], b[5]), w = b[6], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; let nx = -dy / l, ny = dx / l; if (nx + ny * 0.8 > 0) { nx = -nx; ny = -ny; } // toward the light, up and to the left
    const c = b[7], o = pass === 1 ? 0.1 : pass === 2 ? 0.3 : 0; g.lineCap = pass ? 'butt' : 'round'; g.lineWidth = w * [1, 0.74, 0.22][pass];
    g.strokeStyle = 'rgb(' + c.map((v, i) => Math.min(255, v * [0.3, 0.86, 1.5][pass] + hot * [90, 30, 6][i]) | 0) + ')';
    g.beginPath(); g.moveTo(p[0] + nx * w * o, p[1] + ny * w * o); g.lineTo(q[0] + nx * w * o, q[1] + ny * w * o); g.stroke();
  }
}
const DK_Z = [18, 52, 84, 113, 139, 162, 182, 198], dkHalf = z => 27 - (z - 18) / 180 * 18, DK_OR = [186, 92, 42], DK_ST = [104, 114, 122];
/* the derrick's girders: face 0 = back and sides, 1 = the front face */
function dkGirders(front) {
  const B = [], leg = (sx, sy) => { for (let i = 0; i < DK_Z.length - 1; i++) { const a = dkHalf(DK_Z[i]), b = dkHalf(DK_Z[i + 1]); B.push([sx * a, sy * a, DK_Z[i], sx * b, sy * b, DK_Z[i + 1], 3.6, DK_OR]); } };
  const face = (ax, ay, bx, by, w) => { for (let i = 0; i < DK_Z.length - 1; i++) { const z = DK_Z[i], y = DK_Z[i + 1], a = dkHalf(z), b = dkHalf(y); B.push([ax * a, ay * a, z, bx * b, by * b, y, w, DK_ST], [bx * a, by * a, z, ax * b, ay * b, y, w, DK_ST], [ax * b, ay * b, y, bx * b, by * b, y, w * 1.2, DK_OR]); } };
  if (front) { face(-1, 1, 1, 1, 1.5); leg(-1, 1); leg(1, 1); } else { face(-1, -1, 1, -1, 1.2); face(-1, -1, -1, 1, 1); face(1, -1, 1, 1, 1); leg(-1, -1); leg(1, -1); }
  return B;
}
function dkCanvas(w, h, ax, ay, fn) { // w x h world units, foot at (ax, ay); drawn at DK.K px a unit
  const K = DK.K, c = document.createElement('canvas'); c.width = Math.ceil(w * K); c.height = Math.ceil(h * K); const g = c.getContext('2d'); g.scale(K, K); g.translate(ax, ay); g.lineJoin = 'round'; fn(g);
  c.dk = { w, h, ax, ay }; return c;
}
function dkGrime(g, A, rnd, n) { // dirt, chips and streaks on whatever is painted already
  g.save(); g.globalCompositeOperation = 'source-atop'; const { w, h, ax, ay } = A;
  for (let i = 0; i < n; i++) { const x = rnd() * w - ax, y = rnd() * h - ay, k = rnd(); if (k < 0.55) { g.fillStyle = 'rgba(14,12,12,' + (0.05 + rnd() * 0.12) + ')'; g.beginPath(); g.ellipse(x, y, 1 + rnd() * 4, 0.6 + rnd() * 2.4, rnd() * 3, 0, TAU); g.fill(); } else if (k < 0.8) { g.fillStyle = 'rgba(96,46,18,' + (0.12 + rnd() * 0.2) + ')'; g.fillRect(x, y, 0.4 + rnd() * 0.6, 2 + rnd() * 6); } else { g.fillStyle = 'rgba(236,232,220,' + (0.12 + rnd() * 0.2) + ')'; g.fillRect(x, y, 0.3 + rnd() * 0.9, 0.3); } }
  g.restore();
}
function dkHazard(g, x0, x1, y, z0, z1) { g.save(); dkQuad(g, [dkP(x0, y, z1), dkP(x1, y, z1), dkP(x1, y, z0), dkP(x0, y, z0)]); g.clip(); const h = (z1 - z0) * DK.LZ, t = dkP(0, y, z1)[1]; g.fillStyle = '#17181a'; g.fillRect(x0, t, x1 - x0, h); g.fillStyle = '#c79a28'; for (let x = x0 - h; x < x1; x += 6) { g.beginPath(); g.moveTo(x, t + h); g.lineTo(x + h * 1.1, t); g.lineTo(x + h * 1.1 + 3, t); g.lineTo(x + 3, t + h); g.fill(); } g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x0, t + h * 0.5, x1 - x0, h); g.restore(); }
const DK_FL = [[-45, 34], [45, 34], [-45, -33], [45, -33]], DK_FZ = 66; // floodlight masts
function dkBake(pal) {
  const key = pal.deco; if (DK.art && DK.key === key) return DK.art; DK.key = key;
  const rnd = mulberry32(90210), sn = key === 'frost' ? rnd : null, G1 = [70, 77, 84], G2 = [98, 106, 112], YL = [196, 146, 40], A = DK.art = {};
  const mast = (g, x, y) => { dkBeams(g, [[x, y, 18, x, y, DK_FZ, 1.8, DK_ST], [x - 3, y, 24, x, y, 40, 0.9, DK_ST]]); dkBox(g, x - 5, y - 2.5, DK_FZ, x + 5, y + 2.5, DK_FZ + 6, [58, 62, 66]); const q = dkP(x, y + 2.5, DK_FZ + 3); g.fillStyle = '#2c2a24'; g.fillRect(q[0] - 4, q[1] - 1.7, 8, 3); };
  A.back = dkCanvas(132, 70 + 215 * DK.LZ + 20, 66, 16 + 208 * DK.LZ + 32, g => {
    for (const x of [-40, -14, 14, 40]) dkBox(g, x - 5, -38, 0, x + 5, 42, 5, [44, 46, 50]); // skids
    dkBox(g, -50, -37, 5, 50, 39, 18, G1, { panel: 12.5, snow: sn }); dkHazard(g, -50, 50, 39.05, 13, 18);
    g.save(); dkQuad(g, [dkP(-30, -30, 18), dkP(30, -30, 18), dkP(30, 37, 18), dkP(-30, 37, 18)]); g.clip(); g.strokeStyle = 'rgba(0,0,0,.34)'; g.lineWidth = 0.6; for (let v = -30; v < 40; v += 3) { const a = dkP(-30, v, 18), b = dkP(30, v, 18); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } for (let v = -30; v < 31; v += 6) { const a = dkP(v, -30, 18), b = dkP(v, 38, 18); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } g.restore(); // grating
    mast(g, -45, -33); mast(g, 45, -33);
    dkBox(g, -47, -30, 18, -25, -4, 44, [126, 74, 40], { vent: [-44, 38, 15, 6], snow: sn }); dkCyl(g, -41, -23, 2.6, 44, 74, [66, 66, 68], { hole: 1, bands: [58] }); dkCyl(g, -33, -21, 2.2, 44, 64, [66, 66, 68], { hole: 1 }); // engine house
    dkCyl(g, 37, -14, 11, 18, 60, G2, { bands: [28, 40, 52], snow: sn }); dkBeams(g, [[27, -10, 26, 12, -6, 22, 2.6, [88, 94, 100]], [37, -3, 24, 37, 14, 24, 2.4, [88, 94, 100]]]); // mud tank and its pipes
    dkBeams(g, dkGirders(false));
    { const B = []; for (let i = 0; i < 6; i++) B.push([10 + i * 2.4, -17, 18, 5 + i * 1.5, -11, 128 - i * 2, 1.7, [150, 156, 160]]); dkBeams(g, B); } // spare pipe standing in the tower
    dkGrime(g, { w: 132, h: 260, ax: 66, ay: 16 + 208 * DK.LZ + 32 }, rnd, 900);
  });
  A.front = dkCanvas(132, 70 + 215 * DK.LZ + 20, 66, 16 + 208 * DK.LZ + 32, g => {
    dkDrum(g, -22, -4, 24, 26, 7, [84, 88, 92], { bands: [-18, -14, -10, -7] }); dkBox(g, -25, 20, 18, -22, 29, 32, G1); dkBox(g, -4, 20, 18, -1, 29, 32, G1); // winch
    dkBeams(g, dkGirders(true));
    { const B = []; for (let z = 22; z < 190; z += 5) { const h = dkHalf(z); B.push([h - 5, h + 0.6, z, h - 1, h + 0.6, z, 0.7, [150, 150, 146]]); } B.push([dkHalf(20) - 5, dkHalf(20) + 0.6, 20, dkHalf(190) - 5, dkHalf(190) + 0.6, 190, 0.8, [130, 134, 136]]); dkBeams(g, B); } // ladder
    dkBox(g, -14, -14, 108, 14, 15, 111, G1, {}); { const B = []; for (const x of [-14, 0, 14]) B.push([x, 15, 111, x, 15, 120, 0.8, YL]); B.push([-14, 15, 120, 14, 15, 120, 0.9, YL], [-14, 15, 116, 14, 15, 116, 0.6, YL]); dkBeams(g, B); } // monkey board
    dkBox(g, -12, -11, 198, 12, 12, 205, [66, 70, 76], { snow: sn }); dkDrum(g, -7, 7, 0, 209, 5, [120, 90, 44], { bands: [-3, 0, 3] }); // crown
    dkBox(g, 24, 12, 18, 47, 34, 46, [82, 92, 98], { snow: sn }); { const q = dkP(27, 34, 41); g.fillStyle = '#0d1a20'; g.fillRect(q[0], q[1], 17, 11 * DK.LZ); g.strokeStyle = 'rgba(200,220,230,.35)'; g.lineWidth = 0.5; g.strokeRect(q[0], q[1], 17, 11 * DK.LZ); } // driller's cabin
    { const B = []; for (const x of [-50, -36, -24]) B.push([x, 39, 18, x, 39, 29, 0.9, YL]); B.push([-50, 39, 29, -24, 39, 29, 1, YL], [-50, 39, 24, -24, 39, 24, 0.7, YL]); dkBeams(g, B); } // rail
    mast(g, -45, 34); mast(g, 45, 34);
    dkGrime(g, { w: 132, h: 260, ax: 66, ay: 16 + 208 * DK.LZ + 32 }, rnd, 700);
  });
  A.pump = dkCanvas(64, 66, 32, 44, g => {
    dkBox(g, -19, -13, 0, 19, 13, 5, [50, 53, 57], { snow: sn }); for (const x of [-10, 3]) dkBox(g, x, -7, 5, x + 3, 8, 12, G1);
    dkDrum(g, -14, 7, 0, 17, 9.5, [58, 122, 138], { bands: [-9, -2, 5] }); dkBox(g, 9, -8, 5, 18, 8, 21, [128, 76, 40], { vent: [10.5, 17, 6, 4], snow: sn });
    dkBeams(g, [[-6, 0, 25, -6, 0, 31, 2.4, [110, 118, 124]], [-15, -9, 5, -15, -9, 44, 1.6, DK_ST], [7, 6, 14, 14, 11, 5, 2.6, [92, 98, 104]]]); dkHazard(g, -19, 19, 13.05, 1, 4.6);
    dkGrime(g, { w: 64, h: 66, ax: 32, ay: 44 }, rnd, 160);
  });
  A.gen = dkCanvas(72, 72, 36, 48, g => {
    dkBox(g, -23, -14, 0, 23, 14, 4, [46, 49, 53]); dkBox(g, -20, -11, 4, 12, 11, 25, YL, { panel: 10.5, vent: [-17, 20, 11, 5], snow: sn }); dkBox(g, 12, -9, 4, 21, 9, 18, G1, { snow: sn });
    dkCyl(g, -13, -5, 2.4, 25, 38, [64, 64, 66], { hole: 1 }); dkBeams(g, [[17, -6, 18, 17, -6, 48, 1.6, DK_ST]]); { const q = dkP(-1, 11, 21); g.fillStyle = '#15181a'; g.fillRect(q[0], q[1], 10, 6); }
    dkGrime(g, { w: 72, h: 72, ax: 36, ay: 48 }, rnd, 190);
  });
  // shadows on the ground (flat coordinates): the sun's in 2.5D, a short one down and to the right in the old view
  const s = DK.SUN, kx = -s[0] / s[2] * (V25.on ? 1 : 0.8), ky = -s[1] / s[2] * (V25.on ? 1 : 0.8), S = (x, y, z) => [x + z * kx, y + z * ky];
  const hull = (g, x0, y0, x1, y1, z) => { const X = z * kx, Y = z * ky; g.beginPath(); for (let i = 0; i <= 8; i++) { const f = i / 8; dkRect(g, x0 + X * f, y0 + Y * f, x1 - x0, y1 - y0); } g.fill(); };
  A.sh = dkCanvas(330, 330, 90, V25.on ? 200 : 90, g => { g.fillStyle = g.strokeStyle = '#000'; hull(g, -50, -37, 50, 41, 18); hull(g, -47, -30, -25, -4, 44); hull(g, 26, -25, 48, -3, 60); hull(g, 24, 12, 47, 34, 46); g.lineCap = 'round'; for (const b of dkGirders(false).concat(dkGirders(true))) { g.lineWidth = b[6] * 0.9; g.beginPath(); g.moveTo(...S(b[0], b[1], b[2])); g.lineTo(...S(b[3], b[4], b[5])); g.stroke(); } hull(g, -12, -11, 12, 12, 1); { const q = S(0, 0, 203); g.fillRect(q[0] - 11, q[1] - 11, 22, 22); } });
  A.pumpSh = dkCanvas(110, 110, 40, 60, g => { g.fillStyle = '#000'; hull(g, -19, -13, 19, 13, 5); hull(g, -14, -8, 18, 8, 23); });
  A.pit = dkCanvas(220, 220, 110, 110, g => { // the hole that is left: seen from above, in ground coordinates
    const ring = (r, j) => { g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU, q = r * (1 + j * Math.sin(k % 40 * 2.4) * 0.5 + j * Math.sin(k % 40 * 5.7 + 1) * 0.5); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
    const gr = g.createRadialGradient(0, 0, 50, 0, 0, 108); gr.addColorStop(0, 'rgba(18,15,15,.92)'); gr.addColorStop(0.45, 'rgba(26,22,22,.62)'); gr.addColorStop(1, 'rgba(26,22,22,0)'); g.fillStyle = gr; g.fillRect(-110, -110, 220, 220);
    for (let k = 0; k < 4; k++) { ring(62 - k * 9, 0.07); g.fillStyle = ['#4a423e', '#322b29', '#1d1716', '#0b0707'][k]; g.fill(); g.strokeStyle = k < 3 ? 'rgba(200,190,180,.13)' : 'rgba(255,110,50,.35)'; g.lineWidth = 1; g.stroke(); }
    const gl = g.createRadialGradient(0, 4, 2, 0, 0, 34); gl.addColorStop(0, 'rgba(255,120,50,.75)'); gl.addColorStop(0.5, 'rgba(170,40,20,.35)'); gl.addColorStop(1, 'rgba(60,10,8,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill();
    for (let i = 0; i < 70; i++) { const a = rnd() * TAU, r = 58 + rnd() * 34, q = 1.5 + rnd() * 5; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(Math.cos(a) * r + 1.4, Math.sin(a) * r + 1.6, q, q * 0.8, a, 0, TAU); g.fill(); const v = 58 + rnd() * 44 | 0; g.fillStyle = 'rgb(' + v + ',' + (v * 0.94 | 0) + ',' + (v * 0.92 | 0) + ')'; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, q, q * 0.75, a, 0, TAU); g.fill(); }
  });
  return A;
}
function dkRect(g, x, y, w, h) { g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); }
function dkPut(c) { const q = c.dk; ctx.drawImage(c, -q.ax, -q.ay, q.w, q.h); }
function dkLamp(x, y, r, rgb, a) { const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * a; ctx.drawImage(lightSprite(rgb), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; }
function dkUp(o) { ctx.save(); v25Up(ctx, o.x, o.y, groundZ(o.x, o.y)); }
/* alpha of the tower when somebody who matters stands behind it, in either view */
function dkFadeOf(D) { const p = G.player, dy = D.y - p.y, want = !p.dead && dy > 10 && dy < 40 + 205 * DK.LZ / DK.KY && Math.abs(p.x - D.x) < 44 ? 0.38 : 1; D.fa = (D.fa == null ? 1 : D.fa) + (want - (D.fa == null ? 1 : D.fa)) * 0.12; return D.fa; }
const dkOnAt = (D, i) => D.st !== 'idle' && !D.dark && !(D.brk && Math.sin(G.t * 17 + i * 2) > -0.4) && !(D.st === 'quiet' && Math.sin(G.t * 23 + i) > 0.2);

function dkDrawRig(D) {
  const A = dkBake(G.world.pal), t = G.t, fa = dkFadeOf(D);
  if (D.st === 'done') return;
  dkUp(D); if (D.k > 0.1 || D.st === 'armed') ctx.translate(Math.sin(t * 71) * 0.35 * (D.st === 'armed' ? 2 : D.k), Math.sin(t * 83) * 0.3 * D.k);
  // the deck stays solid; only what stands above it fades
  const deck = dkP(0, 0, 18)[1] - 37 * DK.KY, q = A.back.dk, cut = (q.ay + deck) / q.h; ctx.drawImage(A.back, 0, A.back.height * cut, A.back.width, A.back.height * (1 - cut), -q.ax, deck, q.w, q.h * (1 - cut));
  ctx.globalAlpha = fa; ctx.drawImage(A.back, 0, 0, A.back.width, A.back.height * cut, -q.ax, -q.ay, q.w, q.h * cut);
  { // rotary table, pipe, top drive on its cables
    const tb = dkP(0, 2, 20), f = (D.m / 27) % 1, s = D.st === 'idle' ? 0 : f < 0.9 ? f / 0.9 : (1 - f) * 10, load = D.st === 'payload' && D.low > 0, z = load ? 66 - D.low * 44 : D.st === 'quiet' || D.st === 'payload' || D.st === 'armed' ? 40 : 150 - s * 96, b = dkP(0, 2, z), c = dkP(0, 2, 205), sp = D.spin;
    ctx.globalAlpha = 1; ctx.fillStyle = '#15171a'; ctx.beginPath(); ctx.ellipse(0, tb[1], 12, 12 * DK.KY, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#8a7434'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(0, tb[1] - 1, 10, 10 * DK.KY, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#d8c070'; for (let k = 0; k < 6; k++) { const a = sp * 0.6 + k / 6 * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * 10, tb[1] - 1 + Math.sin(a) * 10 * DK.KY, 1.1, 0, TAU); ctx.fill(); }
    if (D.heat > 0.3 || D.jam) dkLamp(0, tb[1], 22, '255,110,40', Math.max(D.heat, D.jam ? 0.6 + 0.3 * Math.sin(t * 9) : 0));
    ctx.globalAlpha = Math.max(fa, 0.6);
    ctx.strokeStyle = 'rgba(16,18,20,.9)'; ctx.lineWidth = 0.9; ctx.beginPath(); for (const x of [-5, -2, 2, 5]) { ctx.moveTo(x * 0.8, c[1]); ctx.lineTo(x, b[1] - 6); } ctx.stroke();
    const jx = D.jam ? Math.sin(t * 40) * 0.8 : 0;
    if (load) { // the bomb on the hook, sinking into the shaft
      const h = Math.min(26, tb[1] - b[1] - 6), y = b[1] + 8, gr = ctx.createLinearGradient(-8, 0, 8, 0); gr.addColorStop(0, '#7a1d12'); gr.addColorStop(0.3, '#e2583a'); gr.addColorStop(1, '#3a0d08');
      if (h > 1) { ctx.fillStyle = gr; ctx.fillRect(-8, y, 16, h); ctx.fillStyle = '#17181a'; ctx.fillRect(-8, y + 5, 16, Math.min(3, Math.max(0, h - 5))); ctx.fillStyle = '#ffd23c'; ctx.fillRect(-8, y + 9, 16, Math.min(2, Math.max(0, h - 9))); ctx.fillStyle = 'rgba(255,240,225,.5)'; ctx.fillRect(-8, y, 16, 0.8); }
    } else { ctx.fillStyle = '#3b4146'; ctx.fillRect(-3 + jx, b[1], 6, tb[1] - b[1]); ctx.fillStyle = '#a4adb3'; ctx.fillRect(-2 + jx, b[1], 1.8, tb[1] - b[1]); ctx.fillStyle = '#6a7278'; ctx.fillRect(-0.2 + jx, b[1], 1.6, tb[1] - b[1]);
    } if (!load) { ctx.fillStyle = 'rgba(12,14,16,.65)'; for (let y = b[1] + ((sp * 5) % 9); y < tb[1] - 1; y += 9) { ctx.beginPath(); ctx.moveTo(-3 + jx, y); ctx.lineTo(3 + jx, y - 3); ctx.lineTo(3 + jx, y - 1); ctx.lineTo(-3 + jx, y + 2); ctx.fill(); } } // the thread runs down as it turns
    ctx.fillStyle = '#7a4a1e'; ctx.fillRect(-9, b[1] - 9, 18, 15); ctx.fillStyle = '#d28a36'; ctx.fillRect(-9, b[1] - 9, 18, 3); ctx.fillStyle = '#a0662a'; ctx.fillRect(-9, b[1] - 6, 6, 12); ctx.fillStyle = '#22262a'; ctx.fillRect(-5, b[1] + 6, 10, 4); ctx.fillStyle = '#1a1c1e'; ctx.fillRect(-2, b[1] - 3, 9, 1.2); ctx.fillRect(-2, b[1], 9, 1.2);
  }
  ctx.globalAlpha = 1; { const y = dkP(0, 12, 46)[1]; const c2 = (q.ay + y) / q.h; ctx.drawImage(A.front, 0, A.front.height * c2, A.front.width, A.front.height * (1 - c2), -q.ax, y, q.w, q.h * (1 - c2)); ctx.globalAlpha = fa; ctx.drawImage(A.front, 0, 0, A.front.width, A.front.height * c2, -q.ax, -q.ay, q.w, q.h * c2); }
  ctx.globalAlpha = 1;
  if (D.ups.includes('plate')) for (const [x0, x1] of [[-49, -27], [-24, -2], [1, 22]]) { const a = dkP(x0, 40, 27), h = 22 * DK.LZ + 1; const gr = ctx.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, '#93a4b2'); gr.addColorStop(1, '#4e5c68'); ctx.fillStyle = gr; ctx.fillRect(x0, a[1], x1 - x0, h); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x0, a[1], x1 - x0, 0.7); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x0, a[1] + h - 1.2, x1 - x0, 1.2); for (const x of [x0 + 2.5, x1 - 2.5]) for (const y of [2.5, h - 3]) { ctx.beginPath(); ctx.arc(x, a[1] + y, 0.8, 0, TAU); ctx.fill(); } }
  if (D.st !== 'idle') { // cabin window, lamps, the beacon on the crown
    const wq = dkP(27, 34, 41); if (!D.dark) { ctx.globalAlpha = 0.85; ctx.fillStyle = D.brk ? '#6a2a1a' : '#ffcf7a'; ctx.fillRect(wq[0] + 0.6, wq[1] + 0.6, 15.8, 11 * DK.LZ - 1.2); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(20,16,10,.8)'; ctx.fillRect(wq[0] + 8, wq[1], 0.8, 11 * DK.LZ); }
    DK_FL.forEach((l, i) => { if (!dkOnAt(D, i)) return; const p = dkP(l[0], l[1] + 2.5, DK_FZ + 3); ctx.fillStyle = '#fff6dc'; ctx.fillRect(p[0] - 4, p[1] - 1.7, 8, 3); dkLamp(p[0], p[1], 20, '255,236,200', 0.8); });
    const bc = dkP(0, 0, 215), bad = D.brk || D.jam || D.hot || D.dark || D.st === 'armed', on = Math.sin(t * (bad ? 12 : 3.5)) > (bad ? 0 : 0.5); if (on) dkLamp(bc[0], bc[1], bad ? 24 : 15, bad ? '255,60,36' : '255,150,60', 1); ctx.fillStyle = on ? '#ffd0b0' : '#5a1a10'; ctx.beginPath(); ctx.arc(bc[0], bc[1], 1.8, 0, TAU); ctx.fill();
  }
  if (D.flash > 0) dkLamp(0, -20, 60, '255,120,70', Math.min(0.5, D.flash * 4));
  if (D.st === 'payload' || D.st === 'armed') { const p = dkP(0, 2, 20), k = 0.6 + 0.4 * Math.sin(t * 7); dkLamp(p[0], p[1], 46, '255,80,40', 0.8 * k); }
  ctx.restore();
}
function dkDrawSat(s) {
  const D = G.world.drill, A = dkBake(G.world.pal), t = G.t, run = D.st === 'run' || D.st === 'stop', bad = s.pump ? s.down : D.dark && run;
  dkUp(s); const sh = run && !bad ? Math.sin(t * 60 + s.x) * 0.25 : 0; ctx.translate(sh, 0); if (D.st === 'done') ctx.globalAlpha = 1;
  dkPut(s.pump ? A.pump : A.gen);
  if (s.pump) { // the valve wheel
    const q = dkP(-6, 0, 32), a = run && !bad ? t * 3 : 0.4; ctx.strokeStyle = '#5a1712'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(q[0], q[1], 6, 6 * DK.KY * 0.8, 0, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#c23a2a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(q[0], q[1] - 0.4, 6, 6 * DK.KY * 0.8, 0, 0, TAU); for (let k = 0; k < 3; k++) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] + Math.cos(a + k * 2.1) * 6, q[1] + Math.sin(a + k * 2.1) * 6 * DK.KY * 0.8); } ctx.stroke();
  } else if (run && !bad) { const q = dkP(-1, 11, 21); ctx.fillStyle = '#ffd23c'; for (let k = 0; k < 4; k++) if ((t * 5 + k) % 4 > 1) ctx.fillRect(q[0] + 1 + k * 2.2, q[1] + 1.4, 1.4, 3); }
  const m = s.pump ? dkP(-15, -9, 46) : dkP(17, -6, 50), on = bad ? Math.sin(t * 11) > -0.2 : run; ctx.fillStyle = on ? (bad ? '#ff8a6a' : '#b8ffd0') : '#2a2c2e'; ctx.beginPath(); ctx.arc(m[0], m[1], 2.2, 0, TAU); ctx.fill(); if (on) dkLamp(m[0], m[1], bad ? 22 : 12, bad ? '255,70,40' : s.pump ? '90,230,255' : '255,214,90', 1);
  if (s.flash > 0) dkLamp(0, -8, 26, '255,120,70', 0.5);
  ctx.restore();
}
function dkPath(D, s) { // the hose or cable on the ground, foot to foot
  if (s.path) return s.path; const l = Math.hypot(D.x - s.x, D.y - s.y), ux = (D.x - s.x) / l, uy = (D.y - s.y) / l, P = [];
  const x0 = s.x + ux * 14, y0 = s.y + uy * 14, x1 = D.x - ux * 42, y1 = D.y - uy * 40, mx = (x0 + x1) / 2 - uy * s.bend, my = (y0 + y1) / 2 + ux * s.bend;
  for (let i = 0; i <= 14; i++) { const f = i / 14, e = 1 - f; P.push(e * e * x0 + 2 * e * f * mx + f * f * x1, e * e * y0 + 2 * e * f * my + f * f * y1); } return s.path = P;
}
function dkHose(D, s) {
  const P = dkPath(D, s), run = D.st === 'run' && !D.brk, bad = s.pump ? s.down : D.dark && D.st === 'run', w = s.pump ? 6.5 : 3.4, line = (dx, dy) => { ctx.beginPath(); for (let i = 0; i < P.length; i += 2) { const y = P[i + 1] + v25Lift(groundZ(P[i], P[i + 1])) + dy; i ? ctx.lineTo(P[i] + dx, y) : ctx.moveTo(P[i] + dx, y); } };
  ctx.lineCap = ctx.lineJoin = 'round';
  line(2.4, 2.6); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = w + 1.5; ctx.stroke();
  line(0, 0); ctx.strokeStyle = '#17191c'; ctx.lineWidth = w; ctx.stroke(); line(-0.6, -0.8); ctx.strokeStyle = s.pump ? '#46545c' : '#4c4636'; ctx.lineWidth = w * 0.55; ctx.stroke(); line(-1, -1.5); ctx.strokeStyle = 'rgba(226,238,246,.4)'; ctx.lineWidth = w * 0.14; ctx.stroke();
  if (D.st === 'done' || D.st === 'idle') { ctx.lineCap = 'butt'; return; }
  if (bad) { line(-0.6, -0.8); ctx.strokeStyle = 'rgba(255,80,50,' + (0.35 + 0.3 * Math.sin(G.t * 8)) + ')'; ctx.lineWidth = w * 0.3; ctx.stroke(); }
  else { ctx.setLineDash([9, 17]); ctx.lineDashOffset = run ? -G.t * (s.pump ? 70 : 150) : 0; line(-0.6, -0.8); ctx.strokeStyle = s.pump ? 'rgba(120,226,255,.75)' : 'rgba(255,214,90,.75)'; ctx.lineWidth = w * 0.26; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
  ctx.lineCap = 'butt';
}
function dkCrack(x, y, L, f, w, hot) { // jagged splits in the ground, thinning toward the tip: lit far lip, dark gap, glow deep inside
  const ly = v25Lift(groundZ(x, y)), shape = (dx, dy, k) => {
    ctx.beginPath();
    for (const l of L) {
      if (!l.z) { const z = l.z = []; for (let i = 0; i + 1 < l.length; i += 2) { if (i) { const ax = l[i - 2], ay = l[i - 1], bx = l[i], by = l[i + 1], n = Math.hypot(bx - ax, by - ay) || 1; for (const q of [0.34, 0.67]) { const h = (Math.sin(ax * 12.9 + by * 78.2 + q * 37) * 43758.5) % 1 * n * 0.24; z.push(ax + (bx - ax) * q - (by - ay) / n * h, ay + (by - ay) * q + (bx - ax) / n * h); } } z.push(l[i], l[i + 1]); } }
      const P = l.z, N = Math.max(2, Math.ceil(P.length / 2 * f)), e = i => { const m = Math.max(0, i - 1) * 2, q = Math.min(N - 1, i + 1) * 2, ux = P[q] - P[m], uy = P[q + 1] - P[m + 1], n = Math.hypot(ux, uy) || 1, v = w * k * 0.5 * (1 - i / (N - 1)) ** 0.7 * (0.72 + 0.5 * Math.abs(Math.sin(i * 2.3 + P[0]))); return [-uy / n * v, ux / n * v]; };
      for (let i = 0; i < N; i++) { const o = e(i); i ? ctx.lineTo(x + P[i * 2] + o[0] + dx, y + P[i * 2 + 1] + o[1] + dy + ly) : ctx.moveTo(x + P[0] + o[0] + dx, y + P[1] + o[1] + dy + ly); }
      for (let i = N - 1; i >= 0; i--) { const o = e(i); ctx.lineTo(x + P[i * 2] - o[0] + dx, y + P[i * 2 + 1] - o[1] + dy + ly); }
      ctx.closePath();
    }
  };
  shape(1.3, 1.6, 1.15); ctx.fillStyle = 'rgba(214,220,228,.3)'; ctx.fill(); shape(0, 0, 1.1); ctx.fillStyle = 'rgba(14,10,10,.94)'; ctx.fill();
  if (hot > 0) { shape(0.4, 0.5, 0.42); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,96,30,' + hot + ')'; ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
}
function dkDrawFis(f) {
  const k = clamp(f.t / f.warn, 0, 1), ly = v25Lift(groundZ(f.x, f.y)), open = clamp((f.t - f.warn + 0.4) / 0.6, 0, 1), R = 30 + 34 * k;
  ctx.drawImage(ART.hazeDark || lightSprite('0,0,0'), f.x - R * 1.4, f.y - R * 1.4 + ly, R * 2.8, R * 2.8);
  dkCrack(f.x, f.y, f.cr, 0.25 + 0.75 * k, 4 + 6 * k, 0.35 + 0.55 * k * (0.7 + 0.3 * Math.sin(G.t * 14)));
  if (open > 0) { const r = 26 * open, g = ctx.createRadialGradient(f.x, f.y + ly, 2, f.x, f.y + ly, r); g.addColorStop(0, '#050302'); g.addColorStop(0.72, '#120a07'); g.addColorStop(1, 'rgba(40,28,22,.6)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y + ly, r, 0, TAU); ctx.fill(); }
}
const DK_FALL = 1.42; // how far the tower goes over
function dkFallen(D) { // the derrick toppling to the east, then lying across the rim
  const a = DK_FALL * D.fall ** 2.2, c = Math.cos(a), s = Math.sin(a), P = (x, y, z) => { const h = z - 18, X = x + 26, q = dkP(-0 + X * c + h * s - 26 + 60 * D.fall, y + h * 0.16 * s, Math.max(2, 18 * (1 - D.fall) + h * c - X * s * 0.55 + 22 * D.fall)); return q; };
  if (!dkFallen.B) dkFallen.B = dkGirders(false).concat(dkGirders(true)).map(b => { const q = b.slice(); q[7] = b[7].map(v => v * 0.42); return q; });
  dkUp(D);
  if (D.fall >= 1) { // lying still: one picture
    if (!DK.art.wreck || DK.art.wreckOf !== D) { DK.art.wreckOf = D; DK.art.wreck = dkCanvas(330, 170, 60, 100, g => { g.save(); g.filter = 'blur(3px)'; g.globalAlpha = 0.5; g.translate(5, 8); dkBeams(g, dkFallen.B.map(b => { const q = b.slice(); q[7] = [0, 0, 0]; q[6] *= 1.4; return q; }), P); g.restore(); dkBeams(g, dkFallen.B, P); dkGrime(g, { w: 330, h: 170, ax: 60, ay: 100 }, mulberry32(5), 500); }); }
    dkPut(DK.art.wreck);
  } else dkBeams(ctx, dkFallen.B, P, 0.5 * (1 - D.fall));
  ctx.restore();
}
function dkKit(q) { // an upgrade waiting on its pallet
  const U = DRILL.UP[q.id], c = U.col, rgb = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), near = dkNear(q, G.player, 46), b = 1 + Math.sin(G.t * 4 + q.x) * 1;
  if (!q.cv) q.cv = dkCanvas(48, 50, 24, 34, g => { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(4, 3, 19, 11, 0, 0, TAU); g.fill(); dkBox(g, -15, -10, 0, 15, 10, 4, [112, 84, 52], { panel: 5 }); dkBox(g, -12, -8, 4, 12, 8, 19, [74, 82, 88], { panel: 8 }); dkBox(g, -12.4, -3, 4, 12.4, 8.3, 10, rgb.map(v => v * 0.6)); dkBox(g, -9, -5, 19, 9, 5, 22, rgb.map(v => v * 0.75)); dkGrime(g, { w: 48, h: 50, ax: 24, ay: 34 }, mulberry32(q.x | 0), 70); });
  dkUp(q); dkPut(q.cv); dkLamp(0, dkP(0, 0, 22)[1], 22 + b * 2 + (near ? 8 : 0), rgb.join(), near ? 0.9 : 0.55); ctx.restore();
}
function dkDraw(w, vis) {
  const D = w.drill, A = dkBake(w.pal); if (!D.T || !vis(D.x, D.y, 520)) return;
  const gz = o => v25Lift(groundZ(o.x, o.y)), flat = (c, o, a) => { const q = c.dk; ctx.globalAlpha = a; ctx.drawImage(c, o.x - q.ax, o.y - q.ay + gz(o), q.w, q.h); ctx.globalAlpha = 1; };
  if (D.st === 'done') { flat(A.pit, D, 1); for (const s of D.sats) { flat(A.pumpSh, s, 0.4); v25Put(dkDrawSat, s); } if (D.scars) dkCrack(D.x, D.y, D.scars, 1, 15, D.blastT >= 0 ? 0.9 * Math.max(0, 1 - D.blastT / 14) : 0); if (D.fall > 0 || D.blastT >= 0) v25Put(dkFallen, D); return; }
  if (D.scars) dkCrack(D.x, D.y, D.scars, clamp(0.35 + (D.st === 'armed' ? 1 - D.stopT / DRILL.FUSE * 0.4 : 0.25), 0, 1), D.st === 'armed' ? 15 : 11, D.st === 'armed' ? 0.6 + 0.4 * Math.sin(G.t * 11) : 0.5);
  { const R = 120, y = D.y + gz(D); ctx.globalAlpha = 0.75; ctx.drawImage(ART.hazeDark, D.x - R, y - R, R * 2, R * 2); ctx.globalAlpha = 1; } // trodden, oily ground
  for (const s of D.sats) { dkHose(D, s); flat(A.pumpSh, s, 0.4); }
  flat(A.sh, D, 0.4);
  for (const f of D.fis) dkDrawFis(f);
  for (const r of D.rings) { const k = r.t / 0.9; ctx.strokeStyle = 'rgba(230,240,246,' + 0.55 * (1 - k) + ')'; ctx.lineWidth = 16 * (1 - k) + 2; ctx.beginPath(); ctx.arc(D.x, D.y + gz(D), 40 + (r.r - 40) * Math.min(1, k * 1.8), 0, TAU); ctx.stroke(); }
  if (D.st === 'run' && D.ph === 2 && D.press >= 0.3 && dkNear(D, G.player, 420)) { ctx.strokeStyle = 'rgba(230,240,246,' + (0.18 + 0.16 * Math.sin(G.t * 5)) + ')'; ctx.lineWidth = 2; ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.arc(D.x, D.y + gz(D), D.ups.includes('ring') ? 290 : 205, 0, TAU); ctx.stroke(); ctx.setLineDash([]); } // how far the steam reaches
  for (const s of D.sats) if (vis(s.x, s.y, 60)) v25Put(dkDrawSat, s);
  if (D.offer) for (const q of D.offer) v25Put(dkKit, q);
  v25Put(dkDrawRig, D);
}
function dkAir(w, vis) { // the pillar of fire out of the shaft
  const D = w.drill; if (D.st !== 'done' || D.blastT < 0 || D.blastT > 2.4 || !vis(D.x, D.y, 600)) return;
  const t = D.blastT, up = Math.min(1, t * 5), a = t < 1.2 ? 1 : 1 - (t - 1.2) / 1.2, y = D.y + v25Lift(groundZ(D.x, D.y)), H = 560 * up;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [r, col, k] of [[78, '255,90,30', 0.7], [46, '255,170,70', 0.85], [22, '255,246,220', 1]]) for (let i = 0; i < 9; i++) { const f = i / 8, R = r * (1.1 - f * 0.55) * (1 + 0.14 * Math.sin(t * 40 + i * 2)); ctx.globalAlpha = a * k * (1 - f * 0.8); ctx.drawImage(lightSprite(col), D.x - R + Math.sin(t * 17 + i) * 5 * f, y - f * H - R * 1.5, R * 2, R * 3); }
  ctx.restore();
}
function dkLights(w, L, E) {
  const D = w.drill, t = G.t; if (!D.T || !inView(D.x, D.y, 700)) return; const up = z => dkLift(D, z);
  if (D.st === 'done') { const k = 0.35 + 0.1 * Math.sin(t * 3); L(D.x, D.y, 200, '255,96,40', k + (D.blastT >= 0 ? Math.max(0, 1 - D.blastT / 3) : 0)); E(D.x, D.y, 26, '255,110,50', k); if (D.blastT >= 0 && D.blastT < 2.4) { const a = Math.max(0, 1 - D.blastT / 2.4); L(D.x, D.y, 900, '255,170,90', a); E(D.x, D.y - 120, 130, '255,150,70', a); } return; }
  let on = 0; DK_FL.forEach((l, i) => { if (!dkOnAt(D, i)) return; on++; const x = D.x + l[0], y = D.y + l[1]; L(x + l[0] * 2.4, y + l[1] * 2.6, 210, '255,226,186', 0.17); E(x, y + up(DK_FZ + 3), 13, '255,236,200', 0.8); });
  if (on) { L(D.x, D.y, 330, '255,214,170', 0.035 * on); L(D.x, D.y + up(90), 150, '255,206,160', 0.025 * on); }
  else if (D.st === 'idle') L(D.x, D.y, 190, '170,190,220', 0.4); else L(D.x, D.y, 150, '255,70,40', 0.35 + 0.25 * Math.sin(t * 6));
  if (D.heat > 0.3) L(D.x, D.y + 10, 130, '255,110,40', D.heat * 0.7);
  if (D.st === 'payload' || D.st === 'armed') { L(D.x, D.y, 330, '255,80,40', 0.3 + 0.15 * Math.sin(t * 8)); E(D.x, D.y + up(20), 26, '255,90,40', 0.7); }
  for (const s of D.sats) { const bad = s.pump ? s.down : D.dark && D.st === 'run', a = bad ? 0.45 + 0.35 * Math.sin(t * 11) : D.st === 'idle' ? 0.12 : 0.4; L(s.x, s.y, 120, bad ? '255,80,50' : s.pump ? '120,220,255' : '255,214,120', a * 0.6); if (D.st !== 'idle') E(s.x + (s.pump ? -15 : 17), s.y + dkLift(s, 48), 9, bad ? '255,80,50' : s.pump ? '90,230,255' : '255,214,90', bad ? a : 0.7); }
  for (const f of D.fis) { const k = clamp(f.t / f.warn, 0, 1); L(f.x, f.y, 70 + 130 * k, '255,110,40', 0.25 + 0.5 * k); E(f.x, f.y, 10 + 22 * k, '255,110,40', 0.35 * k); }
  if (D.offer) for (const q of D.offer) { const c = DRILL.UP[q.id].col, rgb = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(); L(q.x, q.y, 80, rgb, 0.45); }
}
/* labels and warnings in screen space: readable at night and in fog */
function dkText(txt, x, y, px, col, w = 800) { ctx.font = w + ' ' + px + 'px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px * 0.24); ctx.strokeStyle = 'rgba(6,10,14,.82)'; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); }
function dkBar(x, y, w, f, col) { ctx.fillStyle = 'rgba(6,10,14,.78)'; ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, 9); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x - w / 2, y, w, 5); ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 5); }
function dkMarks(w) {
  const D = w.drill, p = G.player, t = G.t; if (!D.T || D.st === 'done') return;
  const z = SCALE, at = (o, h) => [w2sx(o.x), V25.on ? w2sy(o.y, groundZ(o.x, o.y) + h) : w2sy(o.y, 0) - h * DK.LZ * z]; ctx.save();
  for (const f of D.fis) if (f.t < f.warn) { // where, and how long until
    const [x, y] = at(f, 0), k = f.t / f.warn, R = 56 * z; ctx.strokeStyle = 'rgba(255,122,42,' + (0.5 + 0.4 * Math.sin(t * 12)) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); groundArc(ctx, x, y, R, 0, TAU); ctx.stroke(); ctx.fillStyle = 'rgba(255,90,30,.13)'; ctx.beginPath(); groundArc(ctx, x, y, R * k, 0, TAU); ctx.fill();
    dkText('▲ ' + Math.ceil(f.warn - f.t), x, y - 14, 17, '#ffb070');
  }
  if (D.st === 'armed') {
    const [x, y] = at(D, 0), R = (DRILL.BLAST + p.r) * z, u = 1 - D.stopT / DRILL.FUSE, pu = 0.5 + 0.5 * Math.sin(t * (6 + u * 18));
    ctx.fillStyle = 'rgba(255,40,20,' + (0.05 + 0.08 * pu * (0.4 + u)) + ')'; ctx.beginPath(); groundArc(ctx, x, y, R, 0, TAU); ctx.fill(); ctx.lineWidth = Math.max(4, 5 * z);
    for (let k = 0; k < 48; k++) { ctx.strokeStyle = (k + (t * 6 | 0)) % 2 ? 'rgba(255,200,40,.85)' : 'rgba(20,10,8,.8)'; ctx.beginPath(); groundArc(ctx, x, y, R, k / 48 * TAU, (k + 1) / 48 * TAU); ctx.stroke(); }
    dkText(Math.max(0, D.stopT).toFixed(1), x, y - 60 * z, Math.round(Math.max(30, 34 * z)), D.stopT < 3 ? '#ff4a2a' : '#ffd23c', 900);
    if (!p.dead && dkNear(D, p, DRILL.BLAST + p.r)) { const q = at(p, 40); dkText('GET CLEAR!', q[0], q[1], 22, '#ff5a3c'); }
    ctx.restore(); return;
  }
  const near = dkNear(D, p, 520), u = dkUse(D, p), J = D.job;
  if (near && D.st !== 'quiet') { // name, state, and the depth gauge standing beside the tower
    const [x, y] = at(D, V25.on ? 226 : 222), ty = clamp(y, 150, VH - 120), live = D.st === 'run' || D.st === 'stop';
    if (D.st !== 'idle') /* the marker already names it (objPoints) */ dkText(D.st === 'payload' ? (!D.low ? 'HOOK THE PAYLOAD ON' : D.held ? 'LOWERING THE PAYLOAD' : 'WINCH STOPPED') : D.brk ? 'BROKEN DOWN' : D.jam ? 'BIT JAMMED' : D.hot ? 'OVERHEATED' : D.vent > 0 ? 'VENTING' : Math.floor(D.m) + ' m', x, ty, 20, D.brk || D.jam || D.hot || D.st === 'payload' ? '#ff7a4a' : '#ffe2a0');
    if (live) dkBar(x, ty + 7, 74, D.T.hp / D.T.max, D.T.hp > D.T.max * 0.35 ? '#ffb21e' : '#ff4a2a');
    if (D.low && D.st === 'payload') dkBar(x, ty + 7, 110, D.low, D.held ? '#ffd23c' : '#ff4a2a');
    if (live && D.ph === 2 && D.st === 'run') dkBar(x, ty + 18, 74, D.press, D.press > 0.7 ? '#ff4a2a' : '#e8f0f6');
    if (D.st !== 'idle') { // three layers, the bit where it is now
      const gx = clamp(x - 78 * z, 40, VW - 60), gh = 118, gy = clamp(at(D, 90)[1] - gh / 2, 100, VH - 260); let a = 0;
      ctx.fillStyle = 'rgba(6,10,14,.72)'; ctx.fillRect(gx - 9, gy - 6, 18, gh + 12);
      for (const Y of DRILL.LAYERS) { const y0 = gy + a / dkTotal * gh, y1 = gy + Y.to / dkTotal * gh; ctx.globalAlpha = 0.32; ctx.fillStyle = Y.col; ctx.fillRect(gx - 5, y0, 10, y1 - y0 - 1.5); ctx.globalAlpha = 1; if (D.m > a) ctx.fillRect(gx - 5, y0, 10, Math.min(y1 - 1.5, gy + D.m / dkTotal * gh) - y0); a = Y.to; }
      const by = gy + D.m / dkTotal * gh; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(gx - 7, by - 2); ctx.lineTo(gx + 7, by - 2); ctx.lineTo(gx, by + 7); ctx.fill();
      if (D.low) { const py = gy + D.low * gh; ctx.fillStyle = Math.sin(t * 10) > 0 ? '#ff5a3c' : '#ffd23c'; ctx.beginPath(); ctx.arc(gx, py, 6, 0, TAU); ctx.fill(); }
    }
  }
  if (D.st === 'run') for (const s of D.sats) if (dkNear(s, p, 600)) {
    const bad = s.pump ? s.down : D.dark, hurt = s.T.hp < s.T.max * 0.98; if (!bad && !hurt && !dkNear(s, p, 90)) continue; if (u && u.o === s || J && J.o === s) continue;
    const [x, y] = at(s, 58); dkText(s.pump ? 'PUMP ' + s.id + (bad ? ' DOWN' : '') : bad ? 'NO POWER' : 'GENERATOR', x, y, bad ? 17 : 13, bad ? (Math.sin(t * 9) > 0 ? '#ff7a4a' : '#ffd0b0') : '#9adcf0'); if (!bad && hurt) dkBar(x, y + 5, 40, s.T.hp / s.T.max, '#7fe0ff');
  }
  if (D.offer) for (const q of D.offer) { const U = DRILL.UP[q.id], [x, y] = at(q, 38), nr = u && u.o === q; dkText((nr ? usePrompt() + ' ' : '') + U.name, x, y - 14, nr ? 19 : 16, nr ? '#ffd23c' : U.col); dkText(U.tip, x, y, 12, '#d8e2ea', 700); }
  if (J) { const o = J.o === D ? p : J.o, [x, y] = at(o, J.o === D ? 66 : 62), f = J.k === 'repair' ? D.T.hp / D.T.max : J.t / J.T; dkText(DK_JOB[J.k][1], x, y - 5, 15, '#ffd23c'); dkBar(x, y, 84, f, '#ffd23c'); }
  else if (u && u.k !== 'pick') { const [x, y] = u.o === D ? at(p, 66) : at(u.o, 58); dkText(usePrompt() + ' ' + u.label, x, y - 4, 18, '#ffd23c'); }
  ctx.restore();
}

/* ---------- the test bot: what a sensible player would do next ---------- */
function dkBot(w, p) {
  const D = w.drill, l = Math.hypot(p.x - D.x, p.y - D.y) || 1, ux = (p.x - D.x) / l, uy = (p.y - D.y) / l, rig = (why, use) => ({ x: D.x + ux * (DRILL.R + 22), y: D.y + uy * (DRILL.R + 22), why, tight: true, use }), sat = s => ({ x: s.x + (p.x - s.x) / (Math.hypot(p.x - s.x, p.y - s.y) || 1) * 30, y: s.y + (p.y - s.y) / (Math.hypot(p.x - s.x, p.y - s.y) || 1) * 30, why: s.pump ? 'pump' : 'generator', tight: true, use: !D.job });
  if (D.st === 'idle') return rig('drill', true);
  if (D.st === 'armed') return { x: D.x + ux * (DRILL.BLAST + 190), y: D.y + uy * (DRILL.BLAST + 190), why: 'flee', run: true };
  if (D.st === 'payload') return D.pay.unlocked ? { x: D.x, y: D.y, why: 'lower', keep: 130 } : rig('payload', true);
  if (D.st === 'stop') return { x: D.offer[0].x, y: D.offer[0].y + 26, why: 'upgrade', tight: true, use: true };
  if (D.st === 'run') {
    if (D.brk) return rig('restart', !D.job); if (D.jam) return rig('jam', !D.job);
    if (D.dark) return sat(D.sats[2]); const s = D.sats.find(q => q.pump && q.down); if (s) return sat(s);
    const foes = nearestAlien(p.x, p.y, 0, 150); if (D.press > 0.62) return rig('vent', true); if (!foes && D.T.hp < D.T.max * 0.6 || D.job) return rig('repair', !D.job);
  }
  return { x: D.x, y: D.y, why: 'guard', keep: 130 };
}

mxAdd({
  id: 'drill', kind: 'main', fac: ['bugs'], gen: dkGen, start: dkStart, update: dkUpdate, interact: dkInteract,
  keep: w => [[w.drill.x, w.drill.y, 165]].concat(w.drill.sats.map(s => [s.x, s.y, 60])),
  solid: w => { const D = w.drill, o = D.sats.map(s => [s.x, s.y, s.r]); o.push([D.x, D.y, D.st === 'done' ? 46 : DRILL.R]); return o; },
  done: w => w.drill.st === 'done', done3: w => w.drill.ph + (w.drill.st === 'payload' || w.drill.st === 'armed' ? 1 : 0),
  win: w => { const D = w.drill; D.st = 'done'; D.m = dkTotal; D.fis.length = 0; D.job = D.offer = null; D.T.dead = true; for (const s of D.sats) s.T.dead = true; D.fall = 1; },
  blast: dkBlastAt, cards: dkCards, points: dkPoints, draw: dkDraw, air: dkAir, marks: dkMarks, lights: dkLights, bot: dkBot,
  short: w => 'BORE ' + (w.drill.st === 'done' ? '✓' : Math.floor(w.drill.m) + '/900 M'), stat: w => ['Depth', Math.floor(w.drill.m) + ' m'],
  brief: (w, objRow) => { dkIcons(); return objRow('o', 'drill', 'Guard the drill', 'Start the drill · Keep pumps, power and rig alive for 900 m · Send a payload down and run'); },
  icon: (cls, text) => /DEEP BORE|RIG ARMOUR|^HEAT|PRESSURE|POWER OUT|PAYLOAD/.test(text) ? 'drill' : null,
  mini: (w, c, k, pulse) => dkMini(w, c, k, pulse), tactical: (w, c, ox, oy, k, label, pulse) => dkMini(w, c, k, pulse, ox, oy),
});
