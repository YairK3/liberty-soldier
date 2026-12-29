/* ---------- audio: enemy sounds ----------
   Every enemy type has a profile in P: what it says, how it warns, walks, hurts and dies. The recordings are sounds/fo_<group>_<n>.ogg, built by
   tools/sound/foes.py. Two ways in: AU.def versions of the sounds the game already calls (they look up who stands at x, y), and a hook that watches
   G.aliens for what the game has no call for (a hunter leaping, a brute's steps, someone noticing you). docs/audio/foes.md explains it and how to add a type. */
(() => {
  const K = AU.kit, rnd = (a, b) => a + Math.random() * (b - a);
  /* ---- the recordings ---- name: number of takes. Only the front you fight on is held in memory. */
  const SWARM = { sk_voice: 8, sk_bite: 5, sk_hurt: 5, sk_die: 7, hu_tell: 4, hu_leap: 4, hu_voice: 6, hu_die: 5, sp_tell: 4, sp_spit: 5, sp_voice: 6, sp_die: 5, sw_tell: 4, sw_lob: 4, sw_voice: 5, sw_die: 3,
    br_tell: 4, br_voice: 6, br_hurt: 5, br_die: 4, ch_tell: 5, ch_voice: 6, ch_hurt: 4, ch_die: 3, ch_crash: 3, st_heavy: 6, st_titan: 5, ti_tell: 3, ti_beam: 3, ti_voice: 5, ti_die: 2,
    fl_voice: 7, fl_tell: 4, fl_dive: 4, fl_die: 4, bu_voice: 5, bu_swell: 3, bu_burst: 4, bu_die: 4, ca_rush: 3, ca_song: 3, ca_pulse: 2, ca_open: 3, ca_die: 1,
    gore: 6, burnt: 4, body: 4, splash: 5, hatch: 4, breach: 2, bugcall: 3, lp_legs0: 0, lp_legs1: 0, lp_mass0: 0, lp_mass1: 0, lp_wings: 0, lp_tunnel: 0 };
  const TITHE = { ma_radio: 8, ma_alert: 4, ma_call: 3, ba_step: 6, ba_tell: 4, bolt: 5, hbolt: 5, sh_step: 6, sh_tell: 4, sh_rush: 4, li_tell: 4, li_die: 4, ma_die: 7, ma_hit: 7, as_step: 5, as_spin: 3,
    as_voice: 5, as_hurt: 4, as_die: 3, le_tell: 4, le_fire: 3, ma_steam: 4, fab_press: 4, ma_drop: 2, st_heavy: 6, lp_treads: 0, lp_rotor: 0, lp_ship: 0, lp_fab: 0 };
  let held = null;
  function hold(set) {
    if (held === set) return; const old = held; held = set; const o = {};
    if (old) for (const g in old) if (!(g in set)) { delete K.SMP['fo_' + g]; delete K.BANK['fo_' + g]; }
    for (const g in set) if (!K.BANK['fo_' + g]) o['fo_' + g] = set[g] ? Array.from({ length: set[g] }, (_, i) => 'fo_' + g + '_' + i) : ['fo_' + g];
    AU.bank(o);
  }

  /* ---- profiles ---- a sound is [group, volume, speed].
     size 0 small, 1 medium, 2 heavy, 3 giant · voice idle and hunting chatter · alert when it notices you · hurt · die
     on: { state: sound } the moment a.state becomes that number; prefix '!' on the group = a warning (kept above the crowd)
     pre: [seconds, range, sound] warns this long before an attack that has no wind-up of its own (counts a.atkT down)
     step: [group, volume, speed, stride in units] · legs / mass: its share of the crowd beds · loop: the bed it carries (see beds()) */
  const P = {
    skitter: { size: 0, voice: ['sk_voice', .3, 1], hurt: ['sk_hurt', .26, 1], die: ['sk_die', .42, 1], legs: 1, mass: .5 },
    hunter: { size: 0, voice: ['hu_voice', .32, 1], alert: ['hu_leap', .3, .85], hurt: ['hu_die', .22, 1.35], die: ['hu_die', .45, 1], tell: ['hu_tell', .55, 1], on: { 2: ['hu_leap', .5, 1] }, legs: .8, mass: .8 },
    spitter: { size: 1, voice: ['sp_voice', .3, 1], hurt: ['sp_voice', .24, 1.4], die: ['sp_die', .45, 1], spit: ['sp_spit', .5, 1], pre: [.38, 540, ['!sp_tell', .4, 1]], legs: .7, mass: 1 },
    spewer: { size: 2, voice: ['sw_voice', .34, 1], hurt: ['sw_voice', .28, 1.35], die: ['sw_die', .65, 1], spit: ['sw_lob', .6, 1], pre: [.85, 680, ['!sw_tell', .5, 1]], step: ['st_heavy', .26, 1.25, 34], mass: .8 },
    brute: { size: 2, voice: ['br_voice', .4, 1], hurt: ['br_hurt', .34, 1], die: ['br_die', .65, 1], tell: ['br_tell', .62, 1], wind: ['br_voice', .42, .82], step: ['st_heavy', .4, 1.06, 46] },
    charger: { size: 2, voice: ['ch_voice', .38, 1], hurt: ['ch_hurt', .32, 1], die: ['ch_die', .68, 1], tell: ['ch_tell', .62, 1], wind: ['ch_voice', .42, .85], step: ['st_heavy', .46, .88, 52] },
    titan: { size: 3, voice: ['ti_voice', .55, 1], hurt: ['ti_voice', .36, 1.3], die: ['ti_die', .8, 1], tell: ['ti_tell', .75, 1], on: { 2: ['!ti_beam', .7, 1] }, step: ['st_titan', .75, 1, 62] },
    flyer: { size: 0, voice: ['fl_voice', .3, 1], alert: ['fl_voice', .4, 1.15], hurt: ['fl_voice', .26, 1.4], die: ['fl_die', .45, 1], tell: ['fl_tell', .5, 1], on: { 2: ['fl_dive', .55, 1] }, loop: 'wings' },
    burrower: { size: 1, voice: ['bu_voice', .36, 1], hurt: ['bu_voice', .3, 1.35], die: ['bu_die', .5, 1], tell: ['bu_swell', .75, 1], on: { 2: ['!bu_burst', .7, 1], 3: ['bu_swell', .3, 1.25] }, loop: 'tunnel' },
    cantor: { size: 3, voice: ['br_voice', .55, .72], hurt: ['br_hurt', .42, .7], die: ['ca_die', .85, 1], tell: ['ca_rush', .75, 1], song: ['ca_song', .75, 1], on: { 8: ['ca_open', .6, 1] }, step: ['st_heavy', .6, .72, 58] },
    bailiff: { mach: 1, size: 0, voice: ['ma_radio', .26, 1], alert: ['ma_alert', .34, 1], die: ['ma_die', .5, 1], on: { 1: ['!ba_tell', .4, 1] }, step: ['ba_step', .2, 1, 38] },
    shear: { mach: 1, size: 0, voice: ['ma_radio', .16, 1.35], alert: ['ma_alert', .3, 1.25], die: ['ma_die', .46, 1.18], tell: ['sh_tell', .5, 1], on: { 4: ['sh_rush', .5, 1] }, step: ['sh_step', .2, 1, 30] },
    assessor: { mach: 1, size: 2, voice: ['as_voice', .36, 1], alert: ['ma_alert', .42, .7], hurt: ['as_hurt', .3, 1], die: ['as_die', .7, 1], tell: ['as_spin', .6, 1], loop: 'treads' },
    prime: { mach: 1, size: 3, voice: ['as_voice', .5, .72], alert: ['ma_alert', .5, .55], hurt: ['as_hurt', .4, .72], die: ['as_die', .9, .8], tell: ['as_spin', .75, .78], loop: 'treads' },
    levy: { mach: 1, size: 2, voice: ['ma_steam', .3, 1], alert: ['ma_alert', .38, .8], hurt: ['as_hurt', .26, 1.25], die: ['as_die', .6, 1.22], on: { 1: ['!le_tell', .5, 1] }, step: ['as_step', .32, 1.2, 44] },
    lien: { mach: 1, size: 0, voice: ['ma_radio', .14, 1.6], alert: ['ma_alert', .28, 1.5], die: ['li_die', .48, 1], pre: [.32, 480, ['!li_tell', .34, 1]], loop: 'rotor' },
  };
  /* a type nobody described borrows from the nearest one: by faction, then flying, tunnelling, size, and whether it keeps its distance */
  function like(d) {
    const ranged = d.keep > 0, r = d.r || 12;
    if (d.mach) return d.fly ? 'lien' : r >= 34 ? 'prime' : d.hvy || r >= 20 ? (ranged ? 'levy' : 'assessor') : ranged ? 'bailiff' : 'shear';
    return d.fly ? 'flyer' : d.under ? 'burrower' : r >= 40 ? 'titan' : r >= 22 || d.hvy ? (ranged ? 'spewer' : 'brute') : ranged ? (r >= 18 ? 'spewer' : 'spitter') : (d.speed || 0) > 165 || d.leap ? 'hunter' : 'skitter';
  }
  const memo = Object.create(null);
  function prof(a) {
    if (a.d.coda || a.colo) return null;
    if (a.alpha) return P.cantor; if (a.big && a.type === 'assessor') return P.prime;
    let p = memo[a.type]; if (p) return p;
    const own = P[a.type] || a.d.snd, base = own && own.size != null ? null : P[like(a.d)]; p = memo[a.type] = base ? Object.assign({ on: { 1: ['!' + (base.tell || base.voice)[0], (base.tell || base.voice)[1], 1] } }, base, own) : own;
    return p;
  }
  const who = (x, y) => { const A = typeof G !== 'undefined' && G.aliens; if (A && x != null) for (let i = A.length - 1; i >= 0; i--) if (A[i].x === x && A[i].y === y && !A[i].colo) return A[i]; return null; };
  const play = (s, j, v) => !!s && !!s[0] && K.smp('fo_' + s[0], s[1] * (v || 1), s[2] * rnd(1 - (j || .05), 1 + (j || .05)));

  /* ---- sounds started here ---- the argument is a profile entry. Their names carry the rank in the mix: a tell beats a step */
  const bare = Object.create(null); // '!hu_tell' -> its entry without the mark
  const clean = s => s[0][0] !== '!' ? s : bare[s[0] + s[1]] || (bare[s[0] + s[1]] = [s[0].slice(1), s[1], s[2]]);
  const one = s => { play(s); };
  AU.def({ foetell: one, foeact: one, foestep: s => { play(s, .08); }, foebig: s => { play(s, .06); }, foevoice: s => { play(s, .1); }, foealert: s => { play(s, .08); }, foehurt: s => { play(s, .1); }, foecall: s => { play(s, .03); } });
  AU.family({ foetell: 'tell', foeact: 'call', foestep: 'step', foebig: 'tread', foevoice: 'voice', foealert: 'voice', foehurt: 'voice', foecall: 'warn' });
  Object.assign(AU.mix.families, { tell: { prio: 2.6, cap: 5, range: 1500, near: 380, bus: 'warn', gain: 1.15 }, tread: { prio: 1.7, cap: 5, range: 1700, near: 240, bus: 'fx' } });
  AU.prio({ foealert: 1.6, foehurt: 1, foecall: 3 }); AU.range({ foecall: 4200, foeact: 1500, foevoice: 1150 }); AU.gain({ foecall: 1 });
  AU.gap({ foetell: .05, foeact: .03, foestep: .05, foebig: .07, foevoice: .12, foealert: .3, foehurt: .09, foecall: .5 });
  const start = (n, s, a) => AU.play(n, s, a.x, a.y);

  /* ---- sounds the game already calls ---- */
  const tellOf = (x, y, k) => { const a = who(x, y), p = a && prof(a), s = p && (p[k] || p.tell); return s ? play(s) : false; };
  function dies(x, y) {
    const a = who(x, y);
    if (!a) return G.world && G.world.clutch && Math.abs(G.world.clutch.x - x) < 200 && Math.abs(G.world.clutch.y - y) < 200 ? K.smp('fo_hatch', .5, rnd(.85, 1.15)) : false; // eggs pop with the same call
    const p = prof(a); if (!p || !p.die || !K.has('fo_' + p.die[0])) return false;
    let blast = false; for (let i = G.booms.length - 1, n = 0; i >= 0 && n < 5 && !blast; i--, n++) { const b = G.booms[i]; blast = b.t === 0 && (b.x - x) ** 2 + (b.y - y) ** 2 < (b.r + a.r + 10) ** 2; }
    const fire = a.burn > 0 && !blast;
    play(p.die, .09, blast && p.size < 2 ? .6 : 1);
    if (p.mach) { if (blast) K.smp('fo_ma_hit', .4, rnd(.55, .7), .06); return; }
    if (blast) K.smp('fo_gore', p.size > 1 ? .6 : .42, rnd(.85, 1.1) * (p.size > 1 ? .75 : 1.1), .02); // torn apart
    else if (fire) K.smp('fo_burnt', p.size > 1 ? .5 : .32, rnd(.9, 1.1), .05);                          // sizzles out
    else if (p.size === 1) K.smp('fo_body', .35, rnd(.9, 1.1), .28);
  }
  const hurtAt = Object.create(null); let hurtT = 0;
  function hurts(x, y) { // a voice over the bullet's own sound: now and then for small ones, more often for big ones
    const a = who(x, y), p = a && prof(a); if (!p || !p.hurt) return; const now = AU.ctx.currentTime;
    if (now < hurtT || now < (hurtAt[a.type] || 0) || Math.random() > (p.size > 1 ? .55 : .4)) return;
    hurtT = now + .1; hurtAt[a.type] = now + (p.size > 1 ? rnd(.5, .9) : rnd(.22, .45)); start('foehurt', p.hurt, a);
  }
  AU.def({
    growl: (n, x, y) => tellOf(x, y), screech: (n, x, y) => tellOf(x, y) || (held === SWARM && K.smp('fo_fl_tell', .5, rnd(.8, .9))),
    roar: (n, x, y) => { const a = who(x, y); return a && a.alpha && a.state === 7 ? tellOf(x, y, 'song') : tellOf(x, y); },
    heavygrowl: (n, x, y) => { const a = who(x, y), p = a && prof(a); if (!p) return false; const s = p.size > 2 ? p.voice : p.tell || p.voice; return K.smp('fo_' + s[0], .5, s[2] * .82); },
    heavyservo: (n, x, y) => { const a = who(x, y), p = a && prof(a); if (!p || !K.smp('fo_' + p.voice[0], .55, p.voice[2])) return false; if (p.alert) K.smp('fo_ma_alert', .5, p.alert[2], .25); },
    rumble: (n, x, y) => { const a = who(x, y); return a ? tellOf(x, y) : K.smp('fo_breach', .75, rnd(.95, 1.05)); },
    acid: (n, x, y) => { const a = who(x, y), p = a && prof(a); return p && p.spit ? play(p.spit) : K.smp('fo_splash', .42, rnd(.88, 1.12)); },
    die: (n, x, y) => dies(x, y), mdie: (n, x, y) => dies(x, y),
    hit: (n, x, y) => { if (x != null) hurts(x, y); return false; }, // the squelch itself stays
    metalhit: (n, x, y) => { if (x != null) hurts(x, y); const a = who(x, y); if (a && !a.d.mach && !a.d.coda) return K.smp('smack', .42, rnd(.78, .95)); return K.smp('fo_ma_hit', .26, rnd(.92, 1.1)); },
    servo: (n, x, y) => { if (x != null) return tellOf(x, y); if (held !== TITHE || !K.has('fo_ma_radio')) return false; chatter(n || 1); },
    chitter: n => { if (held !== SWARM || !K.has('fo_sk_voice')) return false; chatter(n || 1); },
    mstep: (n, x, y) => { const a = who(x, y), big = a && a.d.hvy; return big ? K.smp('fo_as_step', a.dropIn && a.stepT == null ? .6 : a.big ? .6 : .42, rnd(.94, 1.06) * (a.big ? .75 : 1)) : K.smp('fo_ba_step', .4, rnd(.7, .8)); },
    spinup: (n, x, y) => tellOf(x, y), rlaunch: () => K.smp('fo_le_fire', .55, rnd(.95, 1.05)),
    bolt: () => K.smp('fo_bolt', .4, rnd(.93, 1.08)), hbolt: () => K.smp('fo_hbolt', .55, rnd(.95, 1.06)),
    fabpress: () => K.smp('fo_fab_press', .45, rnd(.93, 1.07)), dropship: () => K.smp('fo_ma_drop', .65, rnd(.97, 1.03)),
    bugcall: () => called(BUGCALL), machinecall: () => called(MACHCALL),
  });
  AU.prio({ rumble: 2.4 }); AU.gain({ spinup: 1.3 });
  const BUGCALL = ['bugcall', .55, 1], MACHCALL = ['ma_call', .5, 1]; let callT = 0;
  function called(s) { const c = G.calls && G.calls.caller; if (!c || !K.has('fo_' + s[0])) return false; callT = AU.ctx.currentTime + 1.5; start('foecall', s, c); } // comes from the caller, so you can hear where it is

  /* ---- watching the field ---- */
  const NEARBY = 10, near = new Array(NEARBY).fill(null); let nNear = 0, listT = 0, talkT = 0, tdN = 0, tellAt = Object.create(null), alertAt = Object.create(null);
  /* somebody close by says something: the crowd's chatter, from where it stands. Small bugs mostly use Yair's bugvoice set */
  const BUGVOICE = ['', .5, 1];
  function chatter(n) {
    const now = AU.ctx.currentTime; if (now < talkT || !nNear) return; talkT = now + rnd(.8, 1.9) / Math.sqrt(Math.min(6, n));
    const a = near[(Math.random() * nNear) | 0], p = a && a.hp > 0 && prof(a); if (!p || a.under) return;
    if (!p.mach && p.size < 2 && Math.random() < .55) AU.play('foebug', 0, a.x, a.y); else start('foevoice', p.voice, a);
  }
  AU.def({ foebug: () => { K.smp('bugvoice', .2, rnd(.9, 1.25)); } }); AU.family({ foebug: 'voice' }); AU.gap({ foebug: .12 });
  function tell(s, a, now) { // from a profile: '!' = warning. The same unit type warns at most every 0.14 s
    if (s[0][0] === '!') { if (now < (tellAt[s[0]] || 0)) return; tellAt[s[0]] = now + .14; start('foetell', clean(s), a); } else start('foeact', s, a);
  }
  const REACH = 1100 * 1100;
  let cx = 0, cy = 0;
  function watch(a, dt, now) {
    const p = prof(a); if (!p || a.hp <= 0) return;
    const s = a.state | 0, first = a._fs === undefined, was = first ? s : a._fs; a._fs = s;
    const dx = a.x - cx, dy = a.y - cy, far = dx * dx + dy * dy > REACH;
    if (first) { a._fa = !!a.aggro; a._ft = a.atkT || 0; a._fd = Math.random() * 40; a._fv = now + rnd(1, 5); if (!far && a.emerge > 0 && !p.mach && now > hatchT) { hatchT = now + .22; start('foevoice', HATCH, a); } return; }
    if (far) { a._fa = !!a.aggro; return; }
    if (s !== was) {
      const e = p.on && p.on[s]; if (a.alpha && was === 7) { start('foeact', PULSE, a); if (e) start('foealert', e, a); } // the Cantor's song breaks, and it stands open
      else if (e) tell(e, a, now);
      if (was === 2 && s === 0 && a.stun > 0 && p.wind) { if (a.stun > 2.3) start('foeact', CRASH, a); else start('foevoice', p.wind, a); } // ran itself out: winded
    }
    if (a.bite > 0 && !a._fb && !p.mach) start('foeact', BITE, a); a._fb = a.bite > 0;
    if (p.pre && a.aggro && !s) { const t = a.atkT, q = p.pre; if (t <= q[0] && a._ft > q[0] && dx * dx + dy * dy < q[1] * q[1] * 1.2) tell(q[2], a, now); a._ft = t; } else a._ft = a.atkT;
    if (a.aggro !== a._fa) { a._fa = !!a.aggro; if (a.aggro && a.spotted && !(a.emerge > 0)) { const k = p.mach ? 1 : a.type; if (now > (alertAt[k] || 0)) { alertAt[k] = now + 1.1; start('foealert', p.alert || (p.shout = p.shout || [p.voice[0], p.voice[1] * 1.35, p.voice[2] * 1.2]), a); } } }
    else if (!a.aggro && a.sus > .3 && a._fv < now && now > susT) { a._fv = now + rnd(3, 6); susT = now + 1.2; start('foevoice', p.wonder || (p.wonder = [p.voice[0], p.voice[1] * .9, p.voice[2] * (p.mach ? .85 : 1.12)]), a); } // it heard something
  }
  const HATCH = ['hatch', .34, 1], PULSE = ['ca_pulse', .8, 1], CRASH = ['ch_crash', .7, 1], BITE = ['sk_bite', .34, 1], TDBUG = ['sk_die', .2, .72], TDGORE = ['gore', .22, 1], TDMACH = ['ma_die', .22, .7]; let hatchT = 0, susT = 0;
  /* footsteps of the few nearest: a step per stride actually walked */
  function steps(dt) {
    for (let i = 0; i < nNear; i++) {
      const a = near[i]; if (!a || a.hp <= 0 || a.under || a.h > 6 && a.air) continue; const p = prof(a), s = p && p.step; if (!s) continue;
      a._fd += Math.sqrt(a.vx * a.vx + a.vy * a.vy) * dt; const run = (a.type === 'brute' || a.type === 'charger' || a.alpha) && (a.state === 2 || a.state === 6), str = run ? s[3] * 1.5 : s[3];
      if (a._fd < str) continue; a._fd = 0; const big = p.size > 1;
      if (run && !p.gallop) p.gallop = [s[0], s[1] * 1.45, s[2] * 1.1]; start(big ? 'foebig' : 'foestep', run ? p.gallop : s, a);
    }
  }
  /* the nearest few units, heavies counted as half as far */
  const nd = new Float64Array(NEARBY);
  function list(A) {
    nNear = 0;
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.hp <= 0 || a.colo || a.d.coda) continue; const dx = a.x - cx, dy = a.y - cy; let d = dx * dx + dy * dy; if (d > REACH) continue; if (a.r > 19) d *= .25;
      let j = nNear < NEARBY ? nNear++ : d < nd[NEARBY - 1] ? NEARBY - 1 : -1; if (j < 0) continue;
      while (j > 0 && nd[j - 1] > d) { nd[j] = nd[j - 1]; near[j] = near[j - 1]; j--; } nd[j] = d; near[j] = a;
    }
  }

  /* ---- beds ---- the crowd as a crowd: legs and throats left and right of you, thicker with every bug; and what single units carry with them */
  AU.loopDef({ foelegs0: { group: 'fo_lp_legs0', vol: 1, rate: k => k, range: 1300 }, foelegs1: { group: 'fo_lp_legs1', vol: 1, rate: k => k, range: 1300 }, foemass0: { group: 'fo_lp_mass0', vol: 1, range: 1500 }, foemass1: { group: 'fo_lp_mass1', vol: 1, range: 1500 },
    foewings: { group: 'fo_lp_wings', vol: .9, rate: k => k, range: 900 }, foetunnel: { group: 'fo_lp_tunnel', vol: 2.2, rate: k => k, range: 1000 }, foetreads: { group: 'fo_lp_treads', vol: .8, rate: k => k, range: 1300 },
    foerotor: { group: 'fo_lp_rotor', vol: .45, rate: k => k, range: 900 }, foeship: { group: 'fo_lp_ship', vol: 2, rate: k => k, range: 2600 }, foefab: { group: 'fo_lp_fab', vol: .7, range: 1000 } });
  const C = [0, 1].map(() => ({ legs: 0, mass: 0, x: 0, y: 0, run: 0, l: 0, m: 0, px: 0, py: 0, r: 1 })), BED = { wings: null, tunnel: null, treads: null, rotor: null }; let bedT = 0;
  function survey(A) {
    for (const c of C) c.l = c.m = c.x = c.y = c.run = 0;
    let dw = 1e9, dt = 1e9, dr = 1e9, dv = 1e9; BED.wings = BED.tunnel = BED.treads = BED.rotor = null;
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.hp <= 0 || a.colo) continue; const dx = a.x - cx, dy = a.y - cy, d = dx * dx + dy * dy; if (d > REACH) continue; const p = prof(a); if (!p) continue;
      if (p.loop === 'wings') { if (d < dw) { dw = d; BED.wings = a; } } else if (p.loop === 'tunnel') { if (d < dt && a.under && a.aggro) { dt = d; BED.tunnel = a; } } else if (p.loop === 'treads') { if (d < dr) { dr = d; BED.treads = a; } } else if (p.loop === 'rotor') { if (d < dv) { dv = d; BED.rotor = a; } }
      if (p.mach || a.under || a.emerge > 0) continue; const c = C[dx < 0 ? 0 : 1], w = 1 / (1 + d / 90000), v = Math.sqrt(a.vx * a.vx + a.vy * a.vy), go = Math.min(1, v / 90);
      const g = w * (p.legs || 0) * (.08 + .92 * go), m = a.aggro ? w * (p.mass || 0) : 0; c.l += g; c.m += m; c.run += g * Math.min(1.5, v / 150); c.x += (g + m * .3 + .001) * a.x; c.y += (g + m * .3 + .001) * a.y; c.w = (c.w || 0) + g + m * .3 + .001;
    }
    for (const c of C) { if (c.w) { c.px = c.x / c.w; c.py = c.y / c.w; } c.r = c.l > .01 ? .85 + .3 * c.run / c.l : 1; c.w = 0; }
  }
  function beds(dt) {
    const e = Math.min(1, dt * 5);
    for (let i = 0; i < 2; i++) { const c = C[i];
      c.legs += ((1 - Math.exp(-c.l / 4)) * .55 - c.legs) * e; c.mass += (Math.max(0, 1 - Math.exp(-(c.m - 1) / 6)) * .42 - c.mass) * e;
      if (c.legs > .012) { AU.loop(i ? 'foelegs1' : 'foelegs0', c.legs, c.px, c.py); AU.tune(i ? 'foelegs1' : 'foelegs0', c.r); } if (c.mass > .012) AU.loop(i ? 'foemass1' : 'foemass0', c.mass, c.px, c.py); }
    let a = BED.wings; if (a && a.hp > 0) { AU.loop('foewings', a.state === 1 ? .8 : .5, a.x, a.y); AU.tune('foewings', a.state === 2 ? 1.5 : a.state === 1 ? 1.25 : 1); }
    a = BED.tunnel; if (a && a.hp > 0 && a.under) { AU.loop('foetunnel', a.state === 1 ? 1 : .75, a.x, a.y); AU.tune('foetunnel', a.state === 1 ? 1.35 : 1); }
    a = BED.treads; if (a && a.hp > 0) { const k = Math.min(1, Math.hypot(a.vx, a.vy) / 45); AU.loop('foetreads', .22 + .5 * k, a.x, a.y); AU.tune('foetreads', (a.big ? .62 : .8) + .3 * k); }
    a = BED.rotor; if (a && a.hp > 0) { AU.loop('foerotor', .6, a.x, a.y); AU.tune('foerotor', .9 + Math.min(.45, Math.hypot(a.vx, a.vy) / 500)); }
    if (held === TITHE) {
      if (G.machDrops) for (const d of G.machDrops) { const k = d.down ? 1 : Math.min(1, d.t / 2.4) * (d.end ? Math.max(0, 1 - (d.t - d.end) / 5) : 1); if (k > .05) { AU.loop('foeship', k, d.x, d.y); AU.tune('foeship', d.down ? .6 : .85 + .2 * k); } }
      if (fab && !fab.dead) AU.loop('foefab', .7, fab.x, fab.y);
    }
  }
  let fab = null;
  AU.hook((dt, mood, now) => {
    if (typeof G === 'undefined' || !G.world) return;
    const f = G.world.faction || G.faction; hold(f === 'tithe' ? TITHE : f === 'coda' ? held || SWARM : SWARM);
    if (!mood.live || G.state !== 'play' || !G.aliens || !G.player) return;
    const A = G.aliens; cx = G.cam.x; cy = G.cam.y;
    for (let i = 0; i < A.length; i++) watch(A[i], dt, now);
    if (now > listT) { listT = now + .2; list(A); } else if (now > bedT) { bedT = now + .1; survey(A); if (held === TITHE) { fab = null; let b = 1e6; for (const n of G.world.nests) if (n.fab && !n.dead) { const d = (n.x - cx) ** 2 + (n.y - cy) ** 2; if (d < b) { b = d; fab = n; } } } }
    steps(dt); beds(dt);
    const c = G.calls && G.calls.caller; if (c && c.calling > 0 && c.hp > 0 && now > callT) { callT = now + 1.25; start('foecall', c.d.mach ? MACHCALL : BUGCALL, c); } // keeps calling until it is through or dead
    const td = G.takedowns | 0; if (td > tdN) { const p = G.player; if (held === TITHE) start('foeact', TDMACH, p); else { start('foeact', TDGORE, p); start('foehurt', TDBUG, p); } } tdN = td; // a silent kill: only you hear it
  });
  AU.onReset(() => { near.fill(null); nNear = 0; listT = bedT = talkT = callT = hatchT = susT = hurtT = 0; fab = null; tellAt = Object.create(null); alertAt = Object.create(null); for (const c of C) c.legs = c.mass = c.l = c.m = 0; for (const k in BED) BED[k] = null; });
  AU.foes = { P, prof, like, get held() { return held === TITHE ? 'tithe' : held ? 'swarm' : null; } };
})();
