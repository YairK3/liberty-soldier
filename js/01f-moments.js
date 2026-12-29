/* ---------- audio: the big moments ----------
   The drop, extraction and the Heron, the destroyer's clock, the last life, and the giants. Recordings are sounds/mo_<group>_<n>.ogg, built by
   tools/sound/moments.py. Nearly everything is read from the game's state in AU.hook, so gameplay files know nothing about it; the sounds the game does call
   at a giant (roar, rumble, screech...) are AU.defs that look up which giant stands there. A new boss needs one entry in BOSS, or none: see docs/audio/moments.md. */
(() => {
  const K = AU.kit, M = AU.mix, rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  /* ---- the recordings ---- name: number of takes (0 = a loop). BASE is always held, the rest only while the planet has a use for it */
  const BASE = { launch: 2, brake: 2, impact: 2, hatch: 2, settle: 2, call: 1, chirp: 4, tick: 4, clock: 1, depart: 1, lastlife: 1, lost: 1, heart: 4, wash: 2, touch: 1, ramp: 2, board: 1, takeoff: 1, hgun: 3, lp_fall: 0, lp_rotor: 0, lp_turb: 0, lp_farheli: 0 };
  const FRONT = { bugs: { cantor: 1, titan: 1 }, tithe: { prime: 1 } };
  const KIT = {
    di: { di_wake: 1, di_groan: 3, di_tell: 3, di_rear: 2, di_erupt: 3, di_roar: 3, di_dive: 3, di_inhale: 2, di_spit: 3, di_slam: 1, di_hurt: 4, di_crack: 3, di_weak: 5, di_plate: 5, di_sink: 2, di_die: 1, di_bone: 3, lp_di_quake: 0, lp_di_drone: 0, lp_di_grind: 0 },
    es: { es_step: 5, es_lift: 4, es_wake: 1, es_horn: 2, es_spin: 3, es_gun: 4, es_alarm: 2, es_open: 2, es_close: 2, es_turn: 3, es_ring: 5, es_weak: 5, es_groan: 3, es_crack: 3, es_gundie: 1, es_fall: 1, es_hull: 1, es_tower: 1, lp_es_engine: 0, lp_es_belly: 0 },
  };
  let held = '';
  function hold(front, kit) {
    const id = (front || '') + '/' + (kit || ''); if (held === id) return; const first = !held; held = id;
    const want = Object.assign({}, BASE, FRONT[front], KIT[kit]), o = {};
    if (!first) for (const g in K.BANK) if (g.startsWith('mo_') && !(g.slice(3) in want)) { delete K.SMP[g]; delete K.BANK[g]; }
    for (const g in want) if (!K.BANK['mo_' + g]) o['mo_' + g] = want[g] ? Array.from({ length: want[g] }, (_, i) => 'mo_' + g + '_' + i) : ['mo_' + g];
    AU.bank(o);
  }
  const has = g => K.has('mo_' + g), smp = (g, v, r, delay) => K.smp('mo_' + g, v == null ? 1 : v, r || 1, delay || 0);

  /* ---- ranks ---- a sound is [group, volume, speed, speed wobble, delay, repeats, seconds between them]; the name it is started under decides who makes room for whom */
  const say = s => { if (!Array.isArray(s)) return; for (let i = 0; i < (s[5] || 1); i++) smp(s[0], s[1], (s[2] || 1) * rnd(1 - (s[3] || 0), 1 + (s[3] || 0)), (s[4] || 0) + i * (s[6] || 1)); };
  Object.assign(M.families, { giant: { prio: 2.9, cap: 7, range: 4600, near: 520, bus: 'big' }, gianthit: { prio: 2.3, cap: 4, range: 1900, near: 420, bus: 'own' } });
  AU.def({ mogiant: say, mostep: say, movoice: say, motell: say, mohit: say, moair: say, moradio: say, moself: say, mofar: say });
  AU.family({ mogiant: 'giant', mostep: 'giant', movoice: 'giant', motell: 'tell', mohit: 'gianthit', moair: 'giant', moradio: 'ui', moself: 'self', mofar: 'ui', herongun: 'ally' });
  AU.prio({ mogiant: 3, mostep: 2.5, motell: 3, moair: 3, mofar: 3, herongun: 2.2 }); AU.range({ motell: 3200, herongun: 3200, mostep: 4000 }); AU.gain({ motell: 1.25 });
  AU.gap({ mohit: .07, mostep: .04, moradio: .06, mogiant: -1, motell: -1, movoice: -1, moair: -1, moself: .1 }); // -1: two different ones may start at the same moment

  /* ================= the drop ================= */
  let pd = 0, launched = false;
  function drop(p, dt) {
    const d = p.dead ? 0 : p.dropT;
    if (d > 0) {
      if (!(pd > 0)) { launched = d > 1.5; if (G.intro && launched) AU.play('moair', ['launch', 1, 1, .03]); else if (launched) { AU.play('moradio', ['chirp', .3]); AU.play('moair', ['launch', .28, .8]); } } // thrown out of the ship; for a reinforcement that happens far above
      const full = G.intro ? 2.4 : 1.7, k = cl(1 - d / full, 0, 1);
      if (d < full) { AU.loop('mofall', .2 + .95 * k * k); AU.tune('mofall', .72 + .6 * k); } // the air gets thicker
      if (d <= .8 && !(pd <= .8 && pd > 0)) AU.play('moair', ['brake', .85, .8 / Math.max(.2, d)]); // the burn ends where the ground begins
    } else if (pd > 0 && !p.dead) {
      AU.play('mogiant', ['impact', 1.05, 1, .04]); AU.play('moair', ['hatch', .5, 1, .05, .2]);
      if (launched && !(G.aggroN > 6)) { AU.play('moradio', ['settle', .4, 1, .04, 1]); M.duck('amb', .22, 1.1, 3.2, .04); } // hot metal ticks, the dust comes down, then the planet's own quiet
    }
    pd = d;
  }
  const own = (x, y) => { const p = G.player; return p && p.x === x && p.y === y && p.dropT <= 0 && has('impact'); };
  AU.def({ podfall: (n, x) => x == null && has('brake') ? undefined : false, podland: (n, x, y) => own(x, y) ? undefined : false }); // his own pod is told above, other pods keep their sounds

  /* ================= extraction ================= */
  const H = { d: 0, v: 0, st: null, on: false }; let pe = -1, pres = null, pbo = 0;
  const each = (a, b, at) => a > at && b <= at; // a countdown passed this mark
  function heron(x, y, h, power, dt) { // engines at their true place: the far beat of the blades first, turbines and wash when it is close
    const c = G.cam, hd = hyp(x - c.x, y - c.y), d = hyp(hd, h * 1.1), up = 1 / (1 + (h / 620) ** 2);
    if (!H.on) { H.on = true; H.d = d; H.v = 0; } if (dt > 0) H.v += (cl((d - H.d) / dt, -900, 900) - H.v) * Math.min(1, dt * 6); H.d = d;
    const f = cl(1 / (1 + H.v / 2300), .8, 1.28); // doppler: higher while it comes, lower as it leaves
    AU.loop('moheronfar', cl((d - 260) / 900, 0, 1) * (.55 + .45 * power), x, y); AU.tune('moheronfar', f * (.9 + .12 * power));
    AU.loop('moheron', up * (.35 + .65 * power), x, y); AU.tune('moheron', f * (.8 + .22 * power));
    AU.loop('moturbine', up * (.25 + .75 * power * power), x, y); AU.tune('moturbine', f * (.62 + .5 * power));
  }
  function extraction(p, dt) {
    const t = G.extractT, e = G.world.extract, s = G.shuttle;
    if (t >= 0) {
      if (pe < 0) { if (!s) AU.play('moradio', ['call', .5, 1, 0, .45]); } // the call goes through, right after the alarm
      else { // sparse: half time, then nothing until the engines, then the last ten seconds
        if (each(pe, t, 30) || each(pe, t, 20)) AU.play('moradio', ['chirp', .34]);
        if (t < 10 && Math.ceil(t) < Math.ceil(pe) && t > 0) { const n = Math.ceil(t); AU.play('moradio', ['tick', n > 3 ? .3 + (10 - n) * .025 : .62, n > 3 ? 1 : 1.12]); }
      }
    }
    if (s) {
      if (s.state !== H.st) {
        const was = H.st; H.st = s.state;
        if (s.state === 'land') AU.play('moair', ['wash', .8, 1, .03], e.x, e.y);
        else if (s.state === 'wait') { AU.play('mogiant', ['touch', .85], e.x, e.y); AU.play('moair', ['ramp', .5, 1, .03, .12], e.x - 62, e.y); }
        else if (s.state === 'leave' && was) { AU.play('moair', ['board', .5], e.x - 62, e.y); AU.play('moair', ['takeoff', .85, 1, 0, .25], e.x, e.y); }
      }
      const lost = G.result === 'lose' && s.state === 'wait'; // it can't wait for the dead
      if (s.state === 'approach') heron(s.x, s.y, s.h, .82, dt); else if (s.state === 'land') heron(s.x, s.y, s.h, 1, dt);
      else if (s.state === 'leave') heron(s.x, s.y, s.h, 1.15, dt); else if (!lost) heron(e.x, e.y, 0, .42, dt); else heron(e.x + H.gone * H.gone * 220, e.y, (H.gone += dt) ** 2 * 160, 1.1, dt);
      if (s.board > 0 && !(pbo > 0) && s.state === 'wait') AU.play('moradio', ['chirp', .3, 1.1]); pbo = s.board;
    } else { H.st = null; H.gone = 0; if (t > 10 && t < 21 && e) heron(e.x - 1500 - (t - 10) * 240, e.y - 500 - (t - 10) * 80, 600, .8, dt); else H.on = false; } // on its way before it is in sight
    pe = t;
  }
  AU.def({ heron: (n, x, y) => G.shuttle && G.world && x === G.world.extract.x && y === G.world.extract.y && has('lp_rotor') ? undefined : smp('takeoff', .7, 1.1), // its engines run above; the evacuation lifter leaves with a load
    herongun: () => smp('hgun', .75, rnd(.96, 1.05)) || K.smp('gunRifle', .8, .78) || K.smp('bolt', .5, 1) });
  AU.loopDef({ mofall: { group: 'mo_lp_fall', vol: .85, rate: k => k }, moheronfar: { group: 'mo_lp_farheli', vol: 1.5, rate: k => k, range: 6200 }, moheron: { group: 'mo_lp_rotor', vol: 1.5, rate: k => k, range: 2600 },
    moturbine: { group: 'mo_lp_turb', vol: .5, rate: k => k, range: 1900 }, moquake: { group: 'mo_lp_di_quake', vol: 1.6, rate: k => k, range: 2900 }, modrone: { group: 'mo_lp_di_drone', vol: 1.3, rate: k => k, range: 3200 },
    mogrind: { group: 'mo_lp_di_grind', vol: 1, rate: k => k, range: 2200 }, moengine: { group: 'mo_lp_es_engine', vol: 1.05, rate: k => k, range: 2600 }, mobelly: { group: 'mo_lp_es_belly', vol: 1.2, rate: k => k, range: 1800 } });

  /* ================= the destroyer's clock, the last life, low health ================= */
  let pw = 0, pdep = false, pl = null, pr = 0, beats = 0, low = 100;
  const clockLeft = () => typeof missionLimit === 'function' ? missionLimit() - G.clock : 1e9;
  function warnings() {
    if (G.warned > pw && !pdep) AU.play('mofar', ['clock', .5, 1, 0, .3, G.warned, 2.6]); // the ship sounds its horn far above: once at five minutes, twice at one
    pw = G.warned; const left = clockLeft();
    if (!G.departed && G.warned > 1 && (each(pr, left, 30) || each(pr, left, 10))) AU.play('moradio', ['chirp', .36, .9]); pr = left;
    if (G.departed && !pdep) AU.play('mofar', ['depart', .95]); pdep = !!G.departed;
    if (G.lives === 0 && pl > 0 && !G.departed) AU.play('moself', ['lastlife', .62, 1, 0, .5]); pl = G.lives; // said once
  }
  AU.def({ heart: () => { // it hits hard when it drops, then steps back; it comes forward again if things get worse
    if (!has('heart')) return false; const hp = G.player.hp; if (hp < low - 6) { beats = Math.min(beats, 1); low = hp; } beats++;
    if (beats > 7 && hp > 15 && beats & 1) return; const k = cl(1 - hp / 35, 0, 1); smp('heart', (.42 + .5 * k) * Math.max(.45, 1.08 - .08 * beats), .92 + .16 * k);
  }, moclock: n => has('clock') && has('depart') ? undefined : (AU.play(n > 2 ? 'lose' : 'alarm'), undefined) });

  /* ================= giants =================
     A profile: kit = its recordings · voice(B) = where its mouth is · say = its named sounds
     when: [[test(B), sound, { fit(B): seconds until the attack lands (the take is TELL long and stretched to fit), at(B): place, rank, wait: s }]] starts as test turns true
     loops: [[loop, volume(B), speed(B), at(B)]] · calls: { game sound: a sound, f(B, x, y) giving one, or 0 = silent because `when` covers it } · hit / weak: over the shot's own sound, body: instead of the flesh sound
     die: [[seconds after death, sound, 1 = only in the 2.5D view]] */
  const TELL = 1.5, mouth = B => B.head && !B.head.under ? B.head : B, rage = B => B.hp < B.max * .35, UP = { arc: 1, rear: 1, maw: 1, song: 1, slam: 1 }, TALL = { rear: 1, song: 1, slam: 1 }, up = B => !!UP[B.state], A1 = { x: 0, y: 0 }, A2 = { x: 0, y: 0 }, hole = B => (A1.x = B.ex, A1.y = B.ey, A1);
  const far = B => (A2.x = B.ex + B.ux * B.d.lane, A2.y = B.ey + B.uy * B.d.lane, A2), gunAt = B => B.gun || B, tilt = () => typeof is25d === 'function' && is25d();
  const grow = B => B.state === 'tell' && B.tellMax ? cl(1 - B.stT / B.tellMax, 0, 1) : 0;
  function willFire(B) { // the Escheat's gun has no wind-up of its own: this is the half second before it opens up
    const p = G.player; if (B.gunDead || !B.awake || B.busy || B.stag > 0 || B.burst > 0 || !(B.gunT <= .5) || p.dead || p.dropT > 0) return false; const g = B.gun, d = hyp(p.x - g.x, p.y - g.y);
    return d < 760 && Math.abs(angDiff(B.gunA, Math.atan2(p.y - g.y, p.x - g.x))) < .35 && lineOfSight(g.x, g.y, p.x, p.y);
  }
  const HEAVY = ['es_step', 1, .95, .04], LIGHT = ['es_step', .62, 1.08, .04]; // it limps: one diagonal pair of legs lands harder, so the walk has a beat
  const BOSS = {
    worm: { kit: 'di', voice: mouth,
      wake: ['di_wake', 1.1], idle: B => B.state === 'rear' ? null : up(B) ? null : ['di_groan', .75, rage(B) ? 1.12 : 1, .05], hurt: ['di_hurt', .85, 1, .05], crack: ['di_crack', 1], rage: ['di_roar', 1.1, .92], hit: ['di_plate', .5, 1, .06], weak: ['di_weak', .8, 1, .04],
      when: [
        [B => B.state === 'tell' && !TALL[B.mode], ['di_tell', .95], { fit: B => B.stT, at: hole }], // coming up under you: rock tearing, rising
        [B => B.state === 'tell' && !!TALL[B.mode], ['di_rear', .95], { fit: B => B.stT, at: hole }], // about to rear up: a chord drawing breath
        [up, ['di_erupt', 1.15, 1, .04], { at: hole }],
        [B => B.state === 'arc' && B.s > B.d.lane * .3, ['di_roar', .7, 1.08, .04], { rank: 'movoice' }],
        [B => B.state === 'arc' && B.s >= B.d.lane * (tilt() ? .955 : 1), ['di_dive', 1.05, 1, .04], { at: far }],
        [B => B.state === 'rear' && B.s >= B.d.lane * .36 && B.hold > 3, ['di_roar', 1, 1, .04], { rank: 'movoice' }],
        [B => B.state === 'rear' && B.hold > B.spit && B.spit <= .45, ['di_inhale', .7], { fit: B => B.spit, len: .45, rank: 'motell' }], // a gulp before every spit
        [B => B.d25slam && B.state === 'rear', ['di_slam', 1]],
        [B => B.gape, ['di_roar', 1.05, .9, .04]], // the jaws stand open
        [B => B.state === 'down', ['di_slam', 1.1, .95]], // its whole length hits the ground
        [B => B.stag > 0, ['di_hurt', 1.1, .85], { rank: 'movoice' }],
        [B => B.state === 'down' && B.slide > 0, ['di_sink', .9, 1, .05]],
        [B => B.state === 'recover', ['di_sink', .7, 1, .05]],
      ],
      loops: [
        ['moquake', B => !B.awake ? .3 : B.state === 'tell' ? .8 + .5 * grow(B) : up(B) ? .4 : B.state === 'recover' ? .5 : .85, B => (B.awake ? 1 : .7) + .3 * grow(B) + (rage(B) ? .12 : 0)], // under the ground, where it really is
        ['modrone', B => B.state === 'song' ? .95 : B.state === 'slam' ? .7 : B.state === 'rear' ? (B.hold > 0 ? .85 : .5) : B.state === 'arc' ? .3 : 0, B => rage(B) ? 1.06 : 1, mouth],
        ['mogrind', B => B.state === 'arc' || B.state === 'maw' ? .9 : B.state === 'down' ? (B.slide > 0 ? .8 : .1) : B.state === 'rear' ? (B.s < B.d.lane * .36 || B.hold <= 0 ? .75 : .15) : 0, B => B.state === 'arc' ? 1.1 : .9, hole],
      ],
      calls: { roar: 0, rumble: 0, screech: ['di_spit', .8, 1, .05] },
      die: [[0, ['di_die', 1.2]], [.55, ['di_bone', .6, 1, .1]], [1.0, ['di_bone', .7, .9, .1]], [2.1, ['di_bone', .6, .85, .1]], [2.7, ['di_sink', .6, .8]]] },
    foundry: { kit: 'es', voice: B => B.body || B,
      wake: ['es_wake', 1.1], idle: B => B.open > 0 || B.tell > 0 ? null : Math.random() < .5 ? ['es_horn', .7, rage(B) ? 1.1 : 1, .03] : ['es_groan', .7, 1, .06], hurt: ['es_groan', .7, 1.3, .08], crack: ['es_crack', 1], rage: ['es_horn', 1.1, 1.18], hit: ['es_ring', .6, 1, .07], weak: ['es_weak', .85, 1, .05], body: ['es_ring', .34, 1.35, .08],
      when: [
        [willFire, ['es_spin', .7], { fit: B => Math.max(.2, B.gunT), len: .5, at: gunAt, wait: 1.5 }],
        [B => B.tell > 0, ['es_alarm', .85], { fit: B => B.tell, len: 1.3 }], // the squad alarm: ends as the belly opens
        [B => B.open > 0, ['es_open', 1, 1, .04]], [B => B.awake && !(B.open > 0), ['es_close', .75, 1, .05], { skip: 1 }],
        [B => B.gunDead, ['es_gundie', 1], { at: gunAt }],
        [B => B.beamTell > 0, ['es_horn', .9, .85]], [B => B.rearUp > .15 && B.busy, ['es_groan', 1, .8, .05]], // the furnace beam and the stomp
        [B => B.stag > 0, ['es_crack', 1.1]], [B => B.stag > 0, ['es_groan', 1.1, .7], { rank: 'movoice' }], [B => B.hot > .3, ['es_horn', 1.1, 1.2]],
      ],
      feet: { lift: ['es_lift', .5, 1, .08] },
      loops: [
        ['moengine', B => B.awake ? .8 : .45, B => (B.awake ? .95 : .72) + .1 * Math.max(...B.lift) + (rage(B) ? .16 : 0)],
        ['mobelly', B => B.open > 0 ? 1 : B.tell > 0 ? .4 : rage(B) ? .45 : .12, B => B.open > 0 ? 1.15 : .85], // the furnace is loudest while you can shoot into it
      ],
      calls: { roar: 0, dropalarm: 0, spinup: 0, fabpress: 0, mdie: 0, heavyservo: ['es_turn', .5, 1, .06], hbolt: ['es_gun', .62, 1, .05], mstep: (B, x, y) => B.feet[0].x === x && B.feet[0].y === y || B.feet[3].x === x && B.feet[3].y === y ? HEAVY : LIGHT },
      die: [[0, ['es_fall', 1.05]], [.8, ['es_hull', 1.1], 1], [1.3, ['es_hull', 1], -1], [2.15, ['es_tower', 1.25], 1], [2.2, ['es_tower', .8, 1.15], -1]] },
    fermata: { kit: 'di', idle: B => ['di_groan', .4, 1.9, .05], hurt: ['di_hurt', .5, 1.6, .05], crack: ['di_crack', .7, 1.3], weak: ['di_weak', .7, 1.4], loops: [['modrone', B => B.awake ? .4 : .2, B => B.open > 0 ? 1.5 : 2]], die: [[0, ['di_die', .8, 1.4]]] }, // switched off with its faction; borrows the pipes
  };
  /* a giant nobody described: the kit of its side, warnings from B.tell or a `tell` state, the game's own sounds kept */
  const winds = B => B.tell > 0 ? B.tell : B.state === 'tell' ? B.stT || TELL : 0;
  const LIKE = {
    di: { kit: 'di', voice: mouth, wake: BOSS.worm.wake, idle: ['di_groan', .7], hurt: BOSS.worm.hurt, crack: BOSS.worm.crack, rage: BOSS.worm.rage, hit: BOSS.worm.hit, weak: BOSS.worm.weak, when: [[winds, ['di_tell', .9], { fit: winds }]], loops: [['moquake', B => B.awake ? .6 : .25, B => rage(B) ? 1.1 : 1]], calls: {}, die: BOSS.worm.die },
    es: { kit: 'es', voice: B => B.body || B, wake: BOSS.foundry.wake, idle: ['es_groan', .7], hurt: BOSS.foundry.hurt, crack: BOSS.foundry.crack, rage: BOSS.foundry.rage, hit: BOSS.foundry.hit, weak: BOSS.foundry.weak, body: BOSS.foundry.body, when: [[winds, ['es_alarm', .8], { fit: winds, len: 1.3 }]], feet: BOSS.foundry.feet, loops: [['moengine', B => B.awake ? .7 : .4, B => rage(B) ? 1.1 : .95]], calls: { mstep: BOSS.foundry.calls.mstep }, die: BOSS.foundry.die },
  };
  const memo = Object.create(null);
  function prof(B) {
    let p = memo[B.kind]; if (p) return p; const base = BOSS[B.kind] || LIKE[B.d && B.d.fac === 'tithe' ? 'es' : 'di'];
    p = memo[B.kind] = B.d && B.d.snd ? Object.assign({}, base, B.d.snd, { calls: Object.assign({}, base.calls, B.d.snd.calls), when: (B.d.snd.when || []).concat(B.d.snd.only ? [] : base.when || []) }) : base; return p;
  }
  const state = new WeakMap(), start = (rank, s, at) => AU.play(rank, s, at.x, at.y);
  const ready = P => has(P.kit + '_wake');
  function giant(B, dt, now) {
    const P = prof(B); if (!ready(P)) return; let S = state.get(B);
    if (!S) { S = { w: B.awake, hp: B.hp, hurtT: 0, idleT: now + rnd(5, 9), ph: 0, rage: false, on: [], at: [], feet: [], die: 0 }; state.set(B, S); for (let i = 0; i < (P.when || []).length; i++) S.on[i] = !!P.when[i][0](B); }
    const v = P.voice ? P.voice(B) : B;
    if (B.dead) { while (P.die && S.die < P.die.length && B.deadT >= P.die[S.die][0]) { const [, s, view] = P.die[S.die++]; if (!view || view > 0 === tilt()) { start('mogiant', s, v); if (S.die === 1) M.duck('music', .5, 1.4, 1.6, .05); } } return; }
    if (B.awake && !S.w) { S.w = true; if (P.wake) start('mogiant', P.wake, v); S.idleT = now + rnd(6, 9); }
    for (let i = 0; i < (P.when || []).length; i++) {
      const [test, s, o] = P.when[i], on = !!test(B), was = S.on[i]; S.on[i] = on; if (!on || was || now < (S.at[i] || 0)) continue;
      if (o && o.skip && !S.opened) { S.opened = true; continue; } S.at[i] = now + (o && o.wait || .1);
      const at = o && o.at ? o.at(B) : v; if (o && o.fit) { FIT[0] = s[0]; FIT[1] = s[1]; FIT[2] = (o.len || TELL) / Math.max(.15, o.fit(B)); start('motell', FIT, at); S.hurtT = Math.max(S.hurtT, now + o.fit(B) + 1); /* nothing talks over a warning */ } else start(o && o.rank || 'mogiant', s, at);
      S.idleT = Math.max(S.idleT, now + 1.2);
    }
    if (P.feet && B.feet) for (let i = 0; i < B.feet.length; i++) { const f = B.feet[i], up = f.t > 0; if (up && !S.feet[i]) start('mostep', P.feet.lift, f); S.feet[i] = up; }
    for (const [n, vol, rate, at] of P.loops || []) { const k = vol(B); if (k > .01) { const q = at ? at(B) : B; AU.loop(n, k, q.x, q.y); if (rate) AU.tune(n, rate(B)); } }
    const f = B.hp / B.max; if (B.max !== S.max) { S.max = B.max; S.hp = B.hp; S.ph = f > .75 ? 0 : f > .5 ? 1 : f > .25 ? 2 : 3; }
    const ph = f > .75 ? 0 : f > .5 ? 1 : f > .25 ? 2 : 3;
    if (ph > S.ph) { S.ph = ph; S.hp = B.hp; S.hurtT = now + 2; if (P.crack) start('mogiant', P.crack, v); } // a piece of it gives way at three quarters, half and a quarter
    else if (P.hurt && S.hp - B.hp > B.max * .025 && now > S.hurtT) { S.hp = B.hp; S.hurtT = now + rnd(2.6, 4.8); start('movoice', P.hurt, v); }
    if (!S.rage && rage(B)) { S.rage = true; if (P.rage) start('movoice', P.rage, v); S.idleT = now + 5; }
    if (now > S.idleT) { S.idleT = now + rnd(6, 11) * (S.rage ? .6 : 1) * (B.awake ? 1 : 1.4); const s = typeof P.idle === 'function' ? P.idle(B) : P.idle; if (s) start('movoice', s, v); }
  }
  const FIT = ['', 1, 1];

  /* the game's own calls at a giant */
  function whose(x, y) { // which giant is this sound about?
    const C = typeof G !== 'undefined' && G.colossi; if (!C || x == null) return null;
    for (const B of C) { if (B.x === x && B.y === y || B.ex === x && B.ey === y) return B; for (const a of B.parts) if (a.x === x && a.y === y) return B; if (B.feet) for (const f of B.feet) if (f.x === x && f.y === y) return B; if (B.gun && !B.gunDead && B.burst >= 0 && hyp(B.gun.x - x, B.gun.y - y) < 46) return B; }
    return null;
  }
  const over = n => (arg, x, y) => { const B = whose(x, y); if (!B) return false; const P = prof(B); if (!ready(P)) return false; let s = P.calls && P.calls[n]; if (typeof s === 'function') s = s(B, x, y); if (s === 0) return; if (!s) return false; return smp(s[0], s[1], (s[2] || 1) * rnd(1 - (s[3] || 0), 1 + (s[3] || 0))); };
  const D = {}; for (const n of ['roar', 'rumble', 'screech', 'dropalarm', 'spinup', 'fabpress', 'mdie', 'heavyservo', 'hbolt', 'mstep', 'orb', 'orbcharge', 'riftopen', 'growl', 'heavygrowl', 'acid', 'servo']) D[n] = over(n);
  const struck = k => (arg, x, y) => { const B = whose(x, y), P = B && prof(B), s = P && P[k]; if (s && ready(P)) AU.play('mohit', s, x, y); return false; }; // on top of the shot's own sound, which stays
  D.ping = struck('hit'); D.crit = struck('weak');
  D.hit = (arg, x, y) => { const B = whose(x, y), P = B && prof(B); return P && P.body && ready(P) ? say(P.body) : false; }; AU.def(D); // no flesh on a machine

  /* ---- arrivals: the Cantor when you find it, a Bile Titan or Assessor Prime when it comes for you ---- */
  let seenA = false, comeT = 0;
  function arrivals(now) {
    if (G.alphaSeen && !seenA && G.alpha && G.alpha.hp > 0) AU.play('movoice', ['cantor', 1], G.alpha.x, G.alpha.y); seenA = !!G.alphaSeen;
    if (now < comeT) return; comeT = now + .3; const c = G.cam;
    for (const a of G.aliens) { if (a._mo || a.colo || a.alpha || !a.aggro || !(a.hp > 0) || !(a.type === 'titan' || a.big && a.d.mach) || hyp(a.x - c.x, a.y - c.y) > 1000) continue; a._mo = true; AU.play('movoice', [a.d.mach ? 'prime' : 'titan', .95, 1, .04], a.x, a.y); comeT = now + 4; break; }
  }

  let world = null;
  AU.hook((dt, mood, now) => {
    if (typeof G === 'undefined' || !G.world) return; const w = G.world, p = G.player;
    if (w !== world || !held) { world = w; pd = 0; pe = -1; pw = G.warned | 0; pdep = !!G.departed; pl = G.lives; pr = 1e9; pres = null; pbo = 0; beats = 0; low = 100; seenA = !!G.alphaSeen; H.st = null; H.on = false; H.gone = 0; }
    const C = G.colossi, c0 = C && C.length ? C[0] : null; hold(w.faction || 'bugs', c0 ? prof(c0).kit : w.colo && !w.colo.dead ? (BOSS[w.colo.kind] || LIKE[w.faction === 'tithe' ? 'es' : 'di']).kit : null);
    if (G.state !== 'play' || !p) return;
    drop(p, dt); extraction(p, dt); warnings(); arrivals(now);
    if (p.hp > 45) { beats = 0; low = 100; }
    if (C) for (let i = 0; i < C.length; i++) giant(C[i], dt, now);
    if (G.result && pres !== G.result) { pres = G.result; if (G.result === 'lose') { AU.play('moradio', ['lost', .5, 1, 0, .4]); if (G.shuttle && G.shuttle.state === 'wait') AU.play('moair', ['takeoff', .7, 1, 0, .8], w.extract.x, w.extract.y); } }
  });
  AU.moments = { BOSS, LIKE, prof, state, get held() { return held; } };
})();
