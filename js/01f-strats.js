/* ---------- audio: stratagem, vehicle and objective sounds ----------
   Recordings are sounds/sr_<group>_<n>.ogg, built by tools/sound/strats.py. Two ways in: AU.def versions of what the game calls (they look up the beacon,
   strike or machine standing at x, y), and a hook that watches the game state for what has no call: a jet on its way, servos, an engine, an upload's progress.
   Only the recordings this mission can need are held (SETS). docs/audio/strats.md explains it and how to give a new stratagem its sounds. */
(() => {
  const K = AU.kit, rnd = (a, b) => a + Math.random() * (b - a), cl = (v, a, b) => v < a ? a : v > b ? b : v, live = () => typeof G !== 'undefined' && !!G.world && !!G.player;
  const now = () => AU.ctx.currentTime, near = (o, x, y) => Math.abs(o.x - x) < 1 && Math.abs(o.y - y) < 1;
  const S = (g, v, r, delay, off, dur, out) => K.smp('sr_' + g, v, r || 1, delay, off, dur, out), J = (g, v, r, j, delay) => S(g, v, (r || 1) * rnd(1 - (j || .05), 1 + (j || .05)), delay);
  const has = g => K.has('sr_' + g), len = g => has(g) ? K.SMP['sr_' + g][0].duration : 0;
  const upto = (g, v, r, left) => { const L = len(g) / r; return left > L ? S(g, v, r, left - L) : S(g, v, r, 0, (L - left) * r); }; // ends (hits) exactly `left` seconds from now

  /* ---- the recordings ---- name: takes (0 = one file, a loop). A set is held while its test is true */
  const inKit = f => (G.active || []).some(f), ids = (...a) => inKit(c => a.includes(c.id));
  const SETS = [
    [() => true, { sub: 3, crack: 5, tail: 4, far: 4, sizzle: 4, thunk: 4, podfall: 2, podland: 3, podopen: 3, crate: 3, supply: 3, shell: 4, key: 8, data: 6, sample: 5, relay: 3, click2: 4, sentry: 5, fold: 3, motordie: 2, gl: 3, rocket: 4, arczap: 5,
      dent: 4, hatch: 3, lp_beacon: 0, lp_smallservo: 0 }],
    [() => ground() === 'dirt', { deb_dirt: 4 }], [() => ground() === 'rock', { deb_rock: 4 }], [() => ground() === 'snow', { deb_snow: 4 }],
    [() => G.faction === 'tithe', { deb_metal: 4 }],
    [() => inKit(c => c.falcon || jets(c)) || some('aa'), { jetin: 2, jet: 3, gunrun: 3, bomblets: 2, napalm: 3, bomb: 1 }], [() => some('aa'), { flak: 4, flakpop: 4, jdive: 1 }],
    [() => inKit(c => guns(c) || c.cat === 'strike') || some('battery'), { shipgun: 4, orbcrack: 3 }],
    [() => inKit(c => c.kind === 'nuke' || c.id === 'sunder') || !!G.world.heart, { nuke: 1, suck: 2, nbc: 1 }],
    [() => inKit(c => /gas|veil|smoke/.test(c.id)) || G.gas.length > 0, { gas: 3, lp_gashiss: 0 }], [() => inKit(c => /stun/.test(c.id)) || SAVE.nade === 'stun', { stun: 3 }],
    [() => ids('lance', 'laser'), { lance: 2, laserup: 1 }], [() => ids('stormrod'), { lp_pylon: 0 }], [() => ids('mines'), { mines: 1 }], [() => ids('shield'), { shieldup: 1, shielddown: 1 }],
    [() => ids('mortar') || some('mortar') || some('battery'), { mortar: 3 }], [() => ids('dog'), { dog: 4, lp_dog: 0 }],
    [() => walking(), { wstep: 5, wgun: 5, wboot: 1, lp_servo: 0 }], [() => driving(), { rstart: 1, rskid: 4, rbump: 4, rcrash: 3, rgun: 4, lp_idle: 0, lp_mid: 0, lp_high: 0 }],
    [() => walking() || driving(), () => { const g = ground(); return { ['gd_' + g]: 4, [g === 'snow' ? 'lp_snow' : 'lp_gravel']: 0 }; }],
    [() => ids('hmgnest', 'atnest', 'barrier') || camp() || driving() || ids('beam'), { hmg: 5, atgun: 3, breech: 2, mount: 2, wallup: 1, wallhit: 4, overheat: 2 }], [() => some('battery') || ids('acannon', 'tube'), { breech: 2, cannon: 4 }],
    [() => ids('ccannon'), { charge: 3 }], [() => ids('tube'), { tubedrop: 2 }],
    [() => !!(G.world.gen || G.world.pois || G.world.sabotage), { core: 3, corelift: 2, genstart: 1, online: 1, lp_gen: 0, radar: 1, armed: 1 }], [() => !!G.world.evac, { door: 1, evac: 2, gasp: 7, crowd: 2 }], [() => some('vault'), { vault: 1 }],
  ];
  function ground() { const d = G.world.pal && G.world.pal.deco; return d === 'frost' ? 'snow' : d === 'ash' ? 'rock' : 'dirt'; }
  function walking() { return !!(G.walkers && G.walkers.length) || inKit(c => c.pod === 'walker' || c.snd === 'walker'); }
  function driving() { return !!(G.rovers && G.rovers.length) || inKit(c => c.pod === 'rover' || c.snd === 'rover'); }
  function camp() { return !!(G.world.camp || typeof EMP !== 'undefined' && EMP.list.length); }
  function some(k) { return [G.world.pois, G.world.outposts].some(L => L && L.some(q => q.k === k)); }
  const files = (g, n) => n ? Array.from({ length: n }, (_, i) => 'sr_' + g + '_' + i) : ['sr_' + g], held = new Map();
  function hold() {
    const want = new Map(), o = {}; for (const [t, set] of SETS) if (t()) { const s = typeof set === 'function' ? set() : set; for (const g in s) want.set(g, s[g]); }
    for (const g of held.keys()) if (!want.has(g)) { delete K.SMP['sr_' + g]; delete K.BANK['sr_' + g]; held.delete(g); }
    for (const [g, n] of want) if (!held.has(g)) { held.set(g, n); o['sr_' + g] = files(g, n); }
    if (Object.keys(o).length) AU.bank(o);
  }

  /* ---- how a stratagem arrives ---- a CALLINS entry may say it itself with snd: 'jet' | 'shell' | 'guns' | 'pod' | 'none'; else its kind decides */
  const jets = c => c.snd === 'jet' || c.falcon || c.kind === 'napalm2', guns = c => c.snd === 'guns' || c.kind === 'barrage' || c.kind === 'creep' || c.kind === 'battery';
  const arrival = c => c.snd || (jets(c) ? 'jet' : guns(c) ? 'guns' : c.kind === 'nuke' ? 'nuke' : c.kind === 'pod' || c.land ? 'pod' : c.kind === 'precision' ? 'none' : c.cat === 'strike' && c.trigger ? 'shell' : 'none'); // precision whistles by itself
  const beaconAt = (x, y) => { for (const b of G.beacons) if (near(b, x, y)) return b; return null; }, strikeAt = (x, y) => { for (const s of G.strikes) if (near(s, x, y)) return s; return null; };

  /* ---- blasts ---- Yair's take is the voice; crack, deep push, what the ground throws up and the roll that follows change every time.
     E = how many went off lately: in a barrage each blast is shorter and drier, so they stay apart instead of smearing into one roar */
  let E0 = 0, eT = 0, tailT = 0, debT = 0, after = [];
  const radius = (x, y) => { const B = G.booms; for (let i = B.length - 1, n = 0; i >= 0 && n < 6; i--, n++) if (B[i].t === 0 && near(B[i], x, y)) return B[i].r; return 0; };
  function blast(big, x, y) {
    if (!live() || !K.has(big ? 'blastHeavy' : 'blastA')) return false;
    const t = now(), r = x == null ? 0 : radius(x, y), s = r ? cl(Math.sqrt(r / (big ? 95 : 62)), .72, 1.45) : 1, sp = x == null ? null : K.spatial(x, y, 3800, 380), d = sp ? sp.d : 0;
    E0 *= Math.exp(-(t - eT) / .55); eT = t; const e = E0; E0 += big ? 1 : .7; const thin = 1 / (1 + .16 * e), c = AU.ctx;
    // the main take through a slightly different tone each time
    const f = c.createBiquadFilter(), hs = c.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = rnd(110, 420); f.Q.value = .7; f.gain.value = rnd(-4, 4); hs.type = 'highshelf'; hs.frequency.value = 2600; hs.gain.value = rnd(-5, 2.5) - (s > 1 ? 1.5 : 0); const g = c.createGain(); f.connect(hs); hs.connect(g); g.connect(K.out); g.gain.setValueAtTime(1, t + (d > 900 ? 1.4 : .5)); g.gain.linearRampToValueAtTime(e > 1 ? .3 : .5, t + (d > 900 ? 3 : 1.8)); // its low rumble makes room for what follows
    const far = d > 1100, dur = e > 3 ? .5 : e > 1.6 ? .8 : e > .8 ? 1.4 : 0;
    K.smp(big ? 'blastHeavy' : 'blastA', (big ? .95 : .82) * cl(s, .8, 1.15) * thin * (far ? .5 : 1), rnd(.93, 1.08) / Math.pow(s, .55), 0, 0, dur, f);
    if (far) { J('far', 1.1 * thin * cl(s, .8, 1.3), 1 / Math.sqrt(s), .1); return; } // far away: the roll that crosses the plain, no debris
    J('crack', .95 * thin * rnd(.7, 1.15), 1.05 / s, .12);
    if (big || s > 1.1) J('sub', (big ? .8 : .45) * thin * s, 1 / s, .08, .015);
    if (e < 3.5 || t > debT) { debT = t + .3; const g = metalNear(x, y) ? 'metal' : ground(); J('deb_' + g, (big ? 1 : .72) * s * thin * rnd(.75, 1.15), rnd(.88, 1.1), .1, .03 + .05 * s); }
    if (t > tailT && d < 1000) { tailT = t + (e > 1 ? 1.1 : .55); J('tail', (big ? .75 : .45) * s * rnd(.8, 1.1), 1 / Math.sqrt(s), .1, .1); }
    if (big && s > .95 && after.length < 3 && x != null) after.push([t + rnd(.9, 1.3), x, y, s]);
  }
  function metalNear(x, y) { if (x == null || G.faction !== 'tithe' || !has('deb_metal')) return false; for (const n of G.world.nests) if (d2(n.x, n.y, x, y) < 170 * 170) return true; for (const q of G.world.outposts || []) if (d2(q.x, q.y, x, y) < 150 * 150) return true; return false; }
  AU.def({ boom: (a, x, y) => blast(false, x, y), bigboom: (a, x, y) => blast(true, x, y),
    aftermath: (s, x, y) => { J('sizzle', .32 * s, rnd(.85, 1.1), .08); J('deb_' + ground(), .16 * s, 1.2, .1, .25); } });

  /* ---- the sequence of a call-in ---- */
  const TONE = { strike: 1.12, bonus: 1.12, defense: .94, weapon: .84, pack: .84, supply: .76, extract: .7 }; // the beacon's note tells what is coming
  const jetPath = (x, y) => { for (let i = G.jets.length - 1; i >= 0; i--) if (Math.abs(G.jets[i].x - x) < 70 && Math.abs(G.jets[i].y - y) < 70) return G.jets[i].ang; return null; };
  function flyby(g, vol, rate, x, y, ang, dir, delay) { // a panner of its own follows the jet along its path
    const c = AU.ctx, t = now() + (delay || 0), pn = c.createStereoPanner(), gn = c.createGain(), at = o => K.spatial(x + Math.cos(ang) * o, y + Math.sin(ang) * o, 3600, 500), mid = at(0), p0 = mid ? mid.p : 0; gn.connect(pn); pn.connect(K.out);
    for (let i = 0; i <= 9; i++) { const o = -1400 + i * 420, tt = t + (o + 1400) / 2800 * .9 + .04, q = at(o), p = q ? cl(q.p - p0, -1, 1) : cl(dir * Math.sign(o || 1) * .9, -1, 1), v = q ? cl(q.v / Math.max(.2, mid ? mid.v : 1), .18, 1.1) : .15; if (i) { pn.pan.linearRampToValueAtTime(p, tt); gn.gain.linearRampToValueAtTime(v, tt); } else { pn.pan.setValueAtTime(p, t); gn.gain.setValueAtTime(v, t); } }
    return S(g, vol, rate, delay, 0, 0, gn);
  }
  const salvo = (n, gap, v, first) => { if (!has('shipgun')) return false; for (let i = 0; i < n; i++) J('shipgun', v * rnd(.75, 1.05), rnd(.9, 1.08), .05, (first || 0) + i * gap * rnd(.88, 1.12)); };
  AU.def({
    beacon: (a, x, y) => {
      const b = live() && beaconAt(x, y); if (!b || !has('thunk')) return false; const c = b.c, first = b.beepT === undefined, k = TONE[c.cat] || 1;
      if (first && !b.sndT) { b.sndT = 1; J('thunk', .75, 1, .08); return void K.smp('el_beacon', .2, k, .09); }
      const last = b.timer < 1; K.smp('el_beacon', last ? .3 : .22, k * (c.kind === 'nuke' ? .8 : 1) * (last ? 1 + .3 * (1 - cl(b.timer, 0, 1)) : 1));
    },
    whistle: (a, x, y) => { // what falls: timed so the scream ends in the hit
      if (!live() || !has('shell')) return false; let left = .8, r = 75; const s = strikeAt(x, y); if (s) { left = Math.max(.05, s.t); r = s.r; } else { const b = beaconAt(x, y); if (b) left = Math.max(.05, b.timer + .06); }
      const q = cl(Math.sqrt(80 / r), .75, 1.25); return upto('shell', s && s.sentry ? .42 : .75, q * rnd(.94, 1.06), left);
    },
    precision: () => { if (!has('orbcrack')) return false; J('orbcrack', 1, 1, .05); J('sub', 1, .8, .03, .04); K.smp('el_precision', .3, 1); },
    approach: (left, x, y) => { upto('jetin', .8, rnd(.95, 1.05), left); }, // before the beacon ends: engines from the side they come from
    jet: (dir, x, y) => { if (!live() || !has('jet') || x == null) return false; const a = jetPath(x, y); return flyby('jet', 1.15, rnd(.96, 1.06), x, y, a == null ? (dir < 0 ? Math.PI : 0) : a, dir || 1); },
    strafe: () => { if (!has('gunrun')) return false; J('gunrun', 1, 1, .04, .24); },
    cluster: () => { if (!has('bomblets')) return false; J('bomblets', .75, 1, .06, .2); J('sizzle', .25, 1.3, .1, .9); },
    napalm: (a, x, y) => { if (!has('napalm')) return false; const run = live() && x != null && jetPath(x, y) != null; J('napalm', .95, .9, .06, run ? .4 : 0); J('sizzle', .4, 1, .1, run ? 1.1 : .5); },
    heavy: (a, x, y) => { const s = live() && x != null && strikeAt(x, y); return s && has('bomb') ? upto('bomb', .95, .95, Math.max(.1, s.t)) : false; }, // a colossus falling uses the older take
    barrage: () => salvo(8, .72, .62, .1), creep: () => salvo(7, .95, .6, .05),
    salvoahead: n => { salvo(n || 3, .3, .8); },
    gas: () => { if (!has('gas')) return false; J('gas', .75, 1, .06); J('thunk', .5, .9, .08); }, veil: () => { if (!has('gas')) return false; for (let i = 0; i < 4; i++) { J('gl', .4, .8, .06, i * .14); J('gas', .3, 1.2, .08, .08 + i * .14); } },
    stun: () => { if (!has('stun')) return false; J('stun', .9, 1, .05); K.smp('el_stun', .3, 1); },
    laserup: () => { if (!has('laserup')) return false; S('laserup', .85, 1); K.smp('el_laserup', .3, 1); },
    lance: () => { if (!has('lance')) return false; J('lance', 1.15, 1, .05); J('tail', .6, .8, .05, .25); K.smp('el_lance', .4, 1); },
    siren: () => { return S('nbc', .55, 1); },
    windback: left => { upto('suck', .85, 1, left); }, // the air drawn in before a nuke
    nuke: () => { if (!has('nuke')) return false; S('nuke', 1.5, 1); J('crack', .8, .7, .04); K.smp('el_nuke', .45, .9); after.push([now() + 2.4, null, null, 1.4], [now() + 4, null, null, 1]); },
    flare: a => { if (a) { J('crack', .22, 1.5, .1); J('sizzle', .4, 1.4, .1, .03); } else if (has('gl')) { J('gl', .7, .9, .06); J('rocket', .25, 1.4, .06, .04); } else return false; },
    mines: () => { if (!has('mines')) return false; J('mines', .7, 1, .05); }, minearm: () => { if (!has('click2')) return false; J('click2', .3, 1.3, .15); }, minetrip: () => { if (!has('click2')) return false; J('click2', .7, .9, .08); K.smp('el_minetrip', .25, 1.1); },
    podfall: (a, x, y) => { if (!live() || !has('podfall')) return false; const p = G.pods && G.pods.find(q => near(q, x, y)); return upto('podfall', .75, rnd(.97, 1.04), p ? Math.max(.1, p.fall) : 1); },
    podland: (a, x, y) => { if (!live() || !has('podland') || (x != null && near(G.player, x, y))) return false; J('podland', .95, 1, .06); J('deb_' + ground(), .4, 1.1, .1, .06); },
    podopen: () => { if (!has('podopen')) return false; J('podopen', .55, 1, .05); }, deploy: () => { if (!has('fold')) return false; J('fold', .6, 1, .05); K.smp('el_deploy', .2, 1, .1); },
  });
  /* ---- turrets, dome, emplacements, the guard dog ---- */
  const alt = (g, v, r, j, old, a, out) => () => { if (J(g, v, r, j)) return; AU.play(old, a); };
  AU.def({
    sentry: () => { if (!has('sentry')) return false; J('sentry', .46, 1, .04); }, mortar: () => { if (!has('mortar')) return false; J('mortar', .75, 1, .06); }, rsentry: () => { if (!has('rocket')) return false; J('rocket', .55, 1.12, .05); },
    turretlow: () => { if (!K.has('el_locktone')) return void AU.play('beep', 1); for (let i = 0; i < 3; i++) K.smp('el_locktone', .28, .8, i * .16); J('click2', .3, 1, .1); }, turretoff: () => { if (has('motordie')) J('motordie', .6, 1.1, .05); }, hatchopen: () => { if (has('podopen')) J('podopen', .42, 1.05, .06); },
    dog: () => { if (!has('dog')) return false; J('dog', .3, 1, .05); },
    shieldup: () => { if (!has('shieldup')) return void AU.play('stim'); S('shieldup', .65, 1); K.smp('el_shieldup', .3, 1, .1); }, shielddown: () => { if (!has('shielddown')) return false; S('shielddown', .65, 1); },
    hmg: () => { if (!has('hmg')) return false; J('hmg', .75, 1, .035); }, atgun: () => { if (!has('atgun')) return false; J('atgun', 1.15, 1, .04); J('breech', .45, 1, .04, .75); }, breech: alt('breech', .55, 1, .05, 'acclip'),
    empmount: n => { if (!has('mount')) return false; if (n) J('mount', .5, 1.05, .05); else { J('fold', .6, .9, .05); J('mount', .4, .85, .05, .45); } }, mountfold: alt('fold', .5, .85, .05, 'equip'),
    overheat: () => { if (!has('overheat')) return false; J('overheat', .6, 1, .05); }, wallup: () => { if (!has('wallup')) return false; S('wallup', .8, 1); }, wallhit: () => { if (!has('wallhit')) return false; J('wallhit', .5, 1, .08); },
    arczap: () => { if (!has('arczap')) return false; J('arczap', .55, 1, .08); K.smp('el_arczap', .2, rnd(.9, 1.1)); }, dent: () => { if (!J('dent', .5, 1, .1)) AU.play('ping'); },
    /* the walker */
    mechstep: (a, x, y) => { if (!has('wstep')) return false; J('wstep', .8, 1, .06); J('gd_' + ground(), .5, .85, .08, .01); },
    mechgun: () => { if (!has('wgun')) return false; J('wgun', .85, 1, .045); }, mechboot: () => { if (!has('wboot')) return false; S('wboot', .7, 1); K.smp('el_mechboot', .25, 1, .6); },
    hatch: alt('hatch', .5, 1, .05, 'equip'), vwarn: () => { if (!K.has('el_chargewarn')) return void AU.play('beep', 1); K.smp('el_chargewarn', .32, .85); K.smp('el_chargewarn', .32, .85, .2); },
    wbreach: () => { if (!has('dent')) return void AU.play('alarm'); J('dent', .8, .6, .05); J('sizzle', .5, 1.2, .05, .1); if (K.has('el_alarm')) K.smp('el_alarm', .35, 1.15, .1); }, motordie: () => { if (!J('motordie', .75, .85, .04)) AU.play('equip'); },
    /* the rover */
    roverstart: () => { if (!has('rstart')) return false; S('rstart', .75, 1); }, rovergun: () => { if (!has('rgun')) return false; J('rgun', .64, 1, .04); }, roverhot: () => { if (!has('overheat')) return false; J('overheat', .5, 1.1, .05); },
    crash: k => { if (!has('rcrash')) return false; const v = cl(k || .6, .25, 1); J('rcrash', .95 * v, 1.15 - .25 * v, .06); J('gd_' + ground(), .5 * v, .8, .08); },
    ram: b => { if (!has('rbump')) return false; J('rbump', b ? .8 : .5, b ? .75 : 1.05, .08); K.smp('squelch', b ? .4 : .3, rnd(.65, .85)); }, skid: () => { if (!has('rskid')) return false; if (ground() === 'snow') J('gd_snow', .4, 1.2, .12); else J('rskid', .38, 1, .08); },
    bump: k => { J('rbump', .42 * k, 1.1, .1); J('gd_' + ground(), .3 * k, 1, .1); },
  });

  /* ---- support weapons ---- the recorded launch or shot in front, the older take under it */
  AU.def({
    rocket: () => { if (!has('rocket')) return false; J('rocket', .85, 1, .05); }, kestrel: () => { if (!has('rocket')) return false; J('rocket', .85, .9, .04); K.smp('el_kestrel', .35, 1); }, tube: () => { if (!has('rocket')) return false; J('cannon', .8, .9, .04); J('rocket', .7, .82, .04, .02); },
    rail: () => { J('crack', .55, 1.1, .06); J('tail', .35, 1.1, .08, .06); return false; }, arc: () => { J('arczap', .35, 1.1, .1); return false; }, chargefire: () => { if (!has('charge')) return false; J('charge', .95, 1, .04); K.smp('el_chargefire', .35, 1); },
    gl: () => { if (!has('gl')) return false; J('gl', .75, 1, .05); }, acannon: () => { if (!has('cannon')) return false; J('cannon', .9, 1.12, .05); }, tubedrop: () => { if (!has('tubedrop')) return false; J('tubedrop', .4, 1, .08); },
    vent: () => { if (!has('overheat')) return false; J('overheat', .5, 1.05, .05); }, acclip: () => { J('click2', .2, .8, .1); return false; },
  });

  /* ---- objectives ---- */
  const two = (f, d, v) => { K.tone(f, .1, 'triangle', v || .06, 1, 0); K.tone(f * 1.5, .16, 'triangle', v || .06, 1, d || .09); };
  let prog = 0; // how far the thing you are waiting for has got: read by the upload chirps, which climb with it
  AU.def({
    keyin: n => { if (!has('key')) return void AU.play('beep', n || 0); J('key', .5, 1, .06); K.tone(520 * Math.pow(2, Math.min(7, n || 0) / 12), .06, 'sine', .07, 1, .012); }, // each arrow one step higher
    keyok: () => { if (!has('relay')) return void AU.play('lock'); J('relay', .6, 1, .03); two(780, .08); }, search: () => { if (!J('crate', .4, 1, .05)) AU.play('beep', 0); J('hatch', .3, 1, .05, .5); },
    linkup: () => { if (!has('relay')) return void AU.play('alarm'); J('relay', .7, .85, .03); J('data', .3, .9, .04, .3); S('lp_smallservo', .35, .9, .15, 0, 1.6); K.smp('el_alarm', .25, 1); }, // dish turns, link opens; enemies hear it too
    linkdone: () => { if (!has('relay')) return void AU.play('done'); J('relay', .5, 1.1, .03); K.smp('el_done', .45, 1, .05); },
    upload: () => { if (!has('data')) return false; J('data', .14 + .06 * prog, .85 + .4 * prog, .04); K.tone(440 * Math.pow(2, prog), .05, 'sine', .035, 1); },
    corelift: () => { if (!J('corelift', .6, 1, .04)) AU.play('pickup'); }, corein: () => { if (!J('core', .85, 1, .04)) return void AU.play('done'); K.smp('el_done', .3, .9, .5); },
    genwake: () => { if (!J('genstart', .9, 1, .01)) return void AU.play('alarm'); K.smp('el_alarm', .22, .9, .6); }, online: () => { if (!J('online', .85, 1, .01)) return void AU.play('done'); K.smp('el_done', .4, .9, .3); },
    mastup: () => { if (!J('genstart', .6, 1.3, .02)) AU.play('spinup'); }, radarping: () => { S('radar', .4, 1); }, sitefound: () => { if (!has('relay')) return void AU.play('ping'); J('relay', .22, 1.3, .05); two(620, .11, .045); },
    batterygun: () => { if (!has('cannon')) return void AU.play('mortar'); J('cannon', 1.2, .75, .04); J('sub', .9, .9, .05); J('breech', .4, .8, .04, .8); }, vaultopen: () => { S('vault', .8, 1); },
    evacalarm: () => { if (!J('evac', .5, 1, .01)) return void AU.play('alarm'); J('evac', .4, 1, .01, 1.5); }, evacdone: () => { J('crowd', .5, 1, .04, .15); AU.play('done'); }, yelp: () => { if (!has('gasp')) return false; J('gasp', .5, 1, .1); },
    doors: (a, x, y) => { if (!live()) return false; const v = G.world.pois && G.world.pois.find(q => q.k === 'vault' && Math.abs(q.x - x) < 4 && Math.abs(q.y - y) < 4); return v && has('vault') ? S('vault', .8, 1) : has('door') ? S('door', .85, 1) : false; },
    armed: () => { if (!has('armed')) return false; S('armed', .6, 1); }, flak: () => { if (!J('flak', .7, 1, .07)) AU.play('hmg'); }, flakpop: () => { J('flakpop', .5, 1, .1); },
    jetdown: (dir, x, y) => { if (!has('jet')) return void AU.play('jet', dir, x, y); const a = jetPath(x, y); flyby('jet', .8, 1, x, y, a == null ? 0 : a, dir); J('jdive', .7, 1, .05, .5); },
    samplepick: () => { if (!has('sample')) return void AU.play('pickup'); J('sample', .4, 1, .06); K.smp('el_pickup', .18, 1.05); }, supply: () => { if (!has('supply')) return false; J('supply', .6, 1, .04); }, weaponup: () => { if (!J('supply', .55, .9, .04)) AU.play('pickup'); J('hatch', .3, 1.1, .05, .1); },
    crateopen: () => { if (!J('crate', .6, 1, .05)) return void AU.play('pickup'); J('supply', .35, 1, .05, .35); },
  });
  AU.loopDef({ // sr_ beds: volume inside, the hook sets level and speed
    engine: { group: 'sr_lp_idle', vol: .45, rate: k => .85 + k * .75 }, srmid: { group: 'sr_lp_mid', vol: .6, rate: k => .55 + k * .65, bus: 'own' }, srhigh: { group: 'sr_lp_high', vol: .42, rate: k => .6 + k * .5, bus: 'own' }, srroll: { group: 'sr_lp_gravel', vol: .55, rate: k => .7 + k * .5 }, srsnow: { group: 'sr_lp_snow', vol: .5, rate: k => .8 + k * .6 },
    srservo: { group: 'sr_lp_servo', vol: .6, rate: k => k, bus: 'own' }, srturret: { group: 'sr_lp_smallservo', vol: .4, rate: k => k, range: 900 }, srdog: { group: 'sr_lp_dog', vol: .28, rate: k => k, range: 700 }, srbeacon: { group: 'sr_lp_beacon', vol: .3, rate: k => k, range: 1300 },
    srgen: { group: 'sr_lp_gen', vol: .7, rate: k => k, range: 1100 }, srpylon: { group: 'sr_lp_pylon', vol: .3, rate: k => k, range: 800 }, srgas: { group: 'sr_lp_gashiss', vol: .3, rate: k => k, range: 1000 },
  });

  /* ---- places in the mix ---- */
  const put = (f, names) => AU.family(Object.fromEntries(names.split(' ').map(n => [n, f])));
  put('kit', 'hatch weaponup supply crateopen corelift breech mountfold bump dent'); put('ui', 'keyin keyok linkup linkdone corein online genwake evacdone samplepick sitefound search'); put('warn', 'vwarn wbreach turretlow evacalarm');
  put('air', 'approach salvoahead windback jetdown'); put('strat', 'hatchopen turretoff motordie mastup radarping vaultopen aftermath'); put('blast', 'batterygun flakpop'); put('foegun', 'flak');
  AU.prio({ aftermath: 1, bump: 1.2, dent: 2.2, radarping: 1.4, hatchopen: 1.6, turretlow: 2.4, sitefound: 2.2, flak: 2.2, windback: 3 }); AU.range({ salvoahead: 9000, barrage: 9000, creep: 9000, jet: 3800, approach: 3800, batterygun: 5000, flak: 2600, flakpop: 3000, mechstep: 2000 });
  AU.gap({ boom: .035, bigboom: .055, dent: .07, bump: .12, flak: .07, sentry: .06, aftermath: .5, upload: .1, samplepick: .06, hmg: .05, skid: .16, jet: .04 });

  /* ---- watching the game ---- */
  let kitT = 0, wa = 0, la = 0, bumpD = 0, warnT = 0, radT = 0, world = null, fall = [];
  const turrets = new Map();
  function newGear() { // a weapon whose sound nobody made borrows the nearest one
    if (typeof WEAPONS === 'undefined') return; const o = {}, names = AU.names(), P = { mechgun: 'gun' };
    for (const id in WEAPONS) { const d = WEAPONS[id], n = d.sound; if (!n || names.includes(n) || o[n]) continue; const like = d.flame ? 'flameon' : d.blast ? (d.blast.r > 50 ? 'rocket' : 'gl') : d.arc ? 'arc' : d.pellets ? 'shotgun' : (d.dmg || 0) > 120 ? 'acannon' : (d.rate || 1) < .12 ? 'mg' : 'dmr'; o[n] = () => { AU.play(like); }; P[n] = 'gun'; }
    if (Object.keys(o).length) { AU.def(o); AU.family(P); }
  }
  function beacons(t) {
    for (const b of G.beacons) {
      if (!b.landed) continue; const k = arrival(b.c), left = b.timer; AU.loop('srbeacon', .5 + .5 * cl(1 - left, 0, 1), b.x, b.y); AU.tune('srbeacon', .7 + .5 * cl(1 - left / 1.5, 0, 1));
      b.sndLeft = left; if (!fall.includes(b)) fall.push(b); if (b.sndA) continue;
      if (k === 'jet' && left < 1.1 && has('jetin')) { b.sndA = 1; const a = b.ang + Math.PI / 2; AU.play('approach', left + .05, b.x - Math.cos(a) * 700, b.y - Math.sin(a) * 700); }
      else if (k === 'guns') { b.sndA = 1; AU.play('salvoahead', 3); }
      else if (k === 'nuke' && left < 1.45) { b.sndA = 1; AU.play('windback', left); }
      else if (k === 'shell' && left <= .8) { b.sndA = 1; AU.play('whistle', 0, b.x, b.y); }
    }
    for (let i = fall.length - 1; i >= 0; i--) { const b = fall[i]; if (G.beacons.includes(b)) continue; fall.splice(i, 1); // triggered: gear packs that stay silent get the voice of their kind
      if (!b.c.trigger || b.sndLeft > .2 || t - lastBig < .1) continue; const c = b.c.cat; AU.play(c === 'defense' ? 'deploy' : c === 'supply' ? 'podopen' : jets(b.c) ? 'jet' : c === 'strike' || c === 'bonus' ? 'precision' : 'podopen', 1, b.x, b.y); }
  }
  let lastBig = 0; AU.mix.onStart((o, I, t) => { if (I.big || I.fam === 'strat' || I.fam === 'air' && o.name !== 'approach') lastBig = t; });
  function machines(dt, t) {
    const p = G.player, w = p.mech, c = p.car;
    if (w && has('lp_servo')) {
      const tq = Math.abs(angDiff(wa, w.torsoA)) / Math.max(dt, .001), lq = Math.abs(angDiff(la, w.legA)) / Math.max(dt, .001); wa = w.torsoA; la = w.legA; const v = Math.hypot(w.vx, w.vy), k = cl(tq / 2.6, 0, 1), m = cl(v / 110 + lq / 4, 0, 1);
      sv += (Math.max(k * .8, m * .55) - sv) * Math.min(1, dt * 9); if (sv > .03) { AU.loop('srservo', sv, w.x, w.y); AU.tune('srservo', .6 + .5 * k + .25 * m); }
      if (w.hp < w.maxHp * .3 && t > warnT) { warnT = t + 2.4; AU.play('vwarn', 0); }
    } else sv = 0;
    if (c && has('lp_idle')) {
      const sp = Math.hypot(c.vx, c.vy), th = Math.abs(c.thr || 0), r = c.rpm; AU.loop('srmid', cl((r - .12) * 2.2, 0, 1) * (.5 + .5 * th), c.x, c.y); AU.tune('srmid', r); AU.loop('srhigh', cl((r - .55) * 2, 0, 1) * (.35 + .65 * th), c.x, c.y); AU.tune('srhigh', r);
      const roll = cl(sp / 330, 0, 1) * (1 + cl(c.slip / 200, 0, .7)), L = ground() === 'snow' ? 'srsnow' : 'srroll'; if (roll > .05) { AU.loop(L, roll, c.x, c.y); AU.tune(L, roll); }
      bumpD -= sp * dt; if (bumpD < 0) { bumpD = rnd(170, 520); if (sp > 170) AU.play('bump', cl(sp / 380, .4, 1), c.x, c.y); }
      if (c.hp < c.maxHp * .25 && t > warnT) { warnT = t + 2.4; AU.play('vwarn', 0); }
    }
    // turrets: unfolding, the servo of the nearest that is turning, and switching off
    let bt = null, bs = .5;
    for (const q of G.turrets) { const o = turrets.get(q); if (!o) { turrets.set(q, { a: q.ang, s: 0 }); if (q.life > q.maxLife - 1) AU.play('deploy', 0, q.x, q.y); continue; } const v = Math.abs(angDiff(o.a, q.ang)) / Math.max(dt, .001); o.a = q.ang; o.s += (v - o.s) * Math.min(1, dt * 10); if (o.s > bs) { bs = o.s; bt = q; } }
    if (bt) { AU.loop('srturret', cl(bs / 5, .15, 1), bt.x, bt.y); AU.tune('srturret', .8 + cl(bs / 9, 0, .7)); }
    if (turrets.size > G.turrets.length) for (const q of turrets.keys()) if (!G.turrets.includes(q)) { turrets.delete(q); AU.play('turretoff', 0, q.x, q.y); }
    const k = p.pack; if (k && k.id === 'dog' && k.ammo > 0 && !p.dead) { AU.loop('srdog', k.target ? 1 : .6, p.x + Math.cos(k.dogA) * 34, p.y + Math.sin(k.dogA) * 34); AU.tune('srdog', k.target ? 1.15 : .95); }
    const T = typeof ARS !== 'undefined' && ARS.towers && ARS.towers[0]; if (T) AU.loop('srpylon', .8, T.x, T.y);
    const g = G.gas[G.gas.length - 1]; if (g && g.max - g.life < 5) AU.loop('srgas', cl(1 - (g.max - g.life) / 5, 0, 1), g.x, g.y);
    for (const q of G.pods) if (q.landed && !q.sndO && q.source) { q.sndO = 1; AU.play('hatchopen', 0, q.x, q.y); }
  }
  let sv = 0;
  function goals(t) { // the machine you are waiting for, as a sound that climbs to its end
    const w = G.world, p = G.player; let q = null, k = 0;
    for (const T of w.terminals || []) if (T.active && !T.done && T.inside) { q = T; k = T.progress; }
    if (!q && w.gen && w.gen.active && !w.gen.done) { q = w.gen; k = w.gen.spin; } if (!q && w.post && w.post.planting) { q = w.post; k = w.post.prog; } if (!q && w.sabotage && w.sabotage.active && w.sabotage.hub.inside && !w.sabotage.done) { q = w.sabotage.hub; k = q.progress; }
    for (const s of w.pois || []) if (s.on && !s.done && (s.k === 'mast' || s.k === 'wreck')) { q = s; k = s.prog; }
    prog = k; if (q && q.k !== 'wreck') { AU.loop('srgen', .55 + .35 * k, q.x, q.y); AU.tune('srgen', .7 + .75 * k); }
    if (G.radarT > 0 && t > radT) { radT = t + 3; for (const s of w.pois || []) if (s.k === 'mast') AU.play('radarping', 0, s.x, s.y); }
    if (w.sabotage && q === w.sabotage.hub && t > radT) { radT = t + .8; AU.play('upload'); }
  }
  AU.hook((dt, mood, t) => {
    if (!live()) return; if (t > kitT || world !== G.world) { world = G.world; kitT = t + 1; hold(); newGear(); }
    if (!mood.live || G.state !== 'play') return;
    beacons(t); machines(dt, t); goals(t);
    for (let i = after.length - 1; i >= 0; i--) if (t > after[i][0]) { const a = after[i]; after.splice(i, 1); AU.play('aftermath', a[3], a[1] == null ? undefined : a[1], a[2]); }
  });
  AU.onReset(() => { turrets.clear(); after = []; fall = []; E0 = eT = tailT = debT = kitT = warnT = radT = sv = lastBig = 0; bumpD = 300; });
  AU.strats = { SETS, held, get bytes() { let n = 0; for (const g of held.keys()) for (const b of K.SMP['sr_' + g] || []) n += b.length * 4; return n; } };
})();
