/* ---------- audio: soldier, guns, impacts and menu sounds ----------
   Recordings: sounds/pl_<group>.ogg, one file per group with its takes in slots of equal length (built by tools/sound/player.py, which prints the table N).
   Yair's picks (gun shots, reloads, squelch, smack) stay the main voice; everything here goes around them. While a recording is missing the older sound plays.
   Two ways in: AU.def versions of the sounds the game calls, and a hook that watches the soldier and the bullets for what it has no call for (the tail after a
   burst, casings, rounds landing, near misses, breath, diving, getting up). docs/audio/player.md explains it. */
(() => {
  const K = AU.kit, rnd = (a, b) => a + Math.random() * (b - a);
  /* group: [takes, seconds per slot] */
  const N = {
    g_rifle: [8, 0.37], g_smg: [6, 0.32], g_mpistol: [6, 0.25], g_shotgun: [4, 1.14], g_dmr: [4, 1.14], g_pistol: [5, 0.78], g_revolver: [4, 1.08], tail_r: [4, 0.66],
    tail_s: [3, 0.48], tail_far: [3, 0.92], tail_big: [3, 2.13], punch: [3, 0.39], mech: [8, 0.1], mechh: [5, 0.23], lock: [3, 0.19], sup_rifle: [6, 0.17],
    sup_smg: [6, 0.17], sup_shotgun: [6, 0.17], sup_dmr: [6, 0.17], brass: [10, 0.53], brass_soft: [5, 0.17], hull: [5, 0.54], magout: [4, 0.32], magin: [3, 0.16],
    bolt: [3, 0.52], belt: [3, 0.92], pouch: [4, 0.34], dry: [6, 0.13], draw: [5, 0.28], drawh: [3, 0.48], pin: [4, 0.2], rock: [8, 0.32], dirt: [6, 0.43],
    snowhit: [6, 0.18], icehit: [6, 0.21], metal: [8, 0.33], chitin: [5, 0.15], ric: [7, 0.45], whiz: [10, 0.27], crackby: [4, 0.18], st_gravel: [8, 0.37],
    st_soil: [8, 0.33], st_snow: [10, 0.42], st_ice: [6, 0.29], st_mud: [8, 0.41], st_water: [10, 0.45], st_metal: [9, 0.33], scuff: [6, 0.22], cloth: [10, 0.32],
    rig: [8, 0.51], rigl: [6, 0.25], fall: [4, 0.66], slide: [4, 0.62], lunge: [4, 0.33], burst: [3, 0.98], breath_in: [5, 0.53], breath_out: [5, 0.75],
    breath_hurt: [5, 0.91], pain: [10, 0.37], pain_big: [5, 0.36], death: [3, 1.47], hk_claw: [4, 0.29], hk_plate: [4, 0.35], hk_blast: [3, 0.87], ui_nav: [8, 0.11],
    ui_sel: [6, 0.11], ui_tab: [4, 0.13], ui_conf: [3, 0.4], ui_err: [3, 0.29], ui_off: [3, 0.12], ui_ready: [3, 0.31], ui_lock: [3, 0.5], ui_done: [3, 0.7],
    ui_pick: [4, 0.27], ui_buy: [3, 0.54], ui_tick: [8, 0.09], ui_kill: [5, 0.09], ui_crit: [3, 0.21], ui_code0: [3, 0.24], ui_code1: [3, 0.24], ui_code2: [3, 0.25],
    ui_code3: [3, 0.24] };
  let asked = false;
  function fetchAll() { // menus first, they are needed at once
    asked = true;
    for (const g of Object.keys(N).sort((a, b) => (b.startsWith('ui_') ? 1 : 0) - (a.startsWith('ui_') ? 1 : 0))) K.fetchBuf('sounds/pl_' + g + '.ogg').then(b => {
      const [n, slot] = N[g], d = b.getChannelData(0), sr = b.sampleRate, L = [];
      for (let i = 0; i < n; i++) {
        const a = Math.round(i * slot * sr); let e = Math.min(d.length, Math.round((i + 1) * slot * sr)) - 1; while (e > a + 200 && Math.abs(d[e]) < .0015) e--;
        const o = AU.ctx.createBuffer(1, e - a + 1, sr); o.copyToChannel(d.subarray(a, e + 1), 0); L.push(o);
      }
      K.SMP['pl_' + g] = L;
    }).catch(e => { if (window.__auDebug) console.warn('pl_' + g + ':', e && e.message); });
  }
  const s = (g, v, r, delay, off, dur) => K.smp('pl_' + g, v, r, delay, off, dur), has = g => K.has('pl_' + g);
  const j = k => rnd(1 - k, 1 + k), inPlay = () => G.state === 'play' && !!G.player;

  /* ---- the ground ---- what a boot, a casing or a round meets at x, y: gravel, soil, snow, ice, mud, water or metal */
  const near = (L, x, y, r) => { if (L) for (const q of L) if (d2(x, y, q.x, q.y) < r * r) return true; return false; };
  function ground(x, y) {
    const w = G.world; if (!w) return 'gravel';
    if (d2(x, y, w.extract.x, w.extract.y) < 78 * 78 || near(w.terminals, x, y, 44) || (w.gen && d2(x, y, w.gen.x, w.gen.y) < 52 * 52) || (w.sabotage && near(w.sabotage.nodes, x, y, 70))) return 'metal';
    const t = typeof terrAt === 'function' && TERR.grid ? terrAt(x, y) : null; if (t) return t.k;
    if (w.deco && w.deco.ice) for (const q of w.deco.ice) if (d2(x, y, q.x, q.y) < q.R * q.R * .7) return 'ice';
    return { ash: 'gravel', snow: 'snow' }[w.pal.weather] || 'soil';
  }
  const HARD = { metal: 1, ice: 1, gravel: .55 };

  /* ---- guns ---- by sound name: g takes of the picked shot, v volume, r pitch range, auto = one voice of many in a burst; mech action, punch low end, tail [group, volume] */
  const RIFLE = { g: 'g_rifle', v: .52, r: [.97, 1.04], auto: 1, sup: 'sup_rifle', mech: 'mech', mv: .055, tail: ['tail_r', .1], case: 'brass' };
  const GUN = {
    shot: RIFLE,
    mg: { g: 'g_rifle', v: .64, r: [.855, .905], auto: 1, sup: 'sup_rifle', mech: 'mechh', mv: .07, punch: .14, tail: ['tail_r', .13, .85], big: .5, case: 'brass' },
    smg: { g: 'g_smg', v: .43, r: [.97, 1.04], auto: 1, sup: 'sup_smg', mech: 'mech', mv: .05, tail: ['tail_s', .08], case: 'brass' },
    mpistol: { g: 'g_mpistol', v: .39, r: [.96, 1.05], auto: 1, sup: 'sup_smg', mech: 'mech', mv: .04, tail: ['tail_s', .06, 1.1], case: 'brass' },
    shotgun: { g: 'g_shotgun', v: .87, r: [.96, 1.03], sup: 'sup_shotgun', mech: 'mechh', mv: .09, md: .12, punch: .24, tail: ['tail_r', .15, .8], big: .7, case: 'hull' },
    dmr: { g: 'g_dmr', v: .77, r: [.97, 1.03], sup: 'sup_dmr', mech: 'mechh', mv: .06, punch: .16, tail: ['tail_r', .14, .88], big: .8, case: 'brass' },
    pistol: { g: 'g_pistol', v: .49, r: [.97, 1.04], sup: 'sup_smg', mech: 'mech', mv: .06, tail: ['tail_s', .08, .9], case: 'brass' },
    revolver: { g: 'g_revolver', v: .82, r: [.825, .875], sup: 'sup_dmr', mech: 'mechh', mv: .05, punch: .2, tail: ['tail_r', .14, .9], big: .5 },
  };
  /* the heavy launchers and cannons keep their shot and get the low end and the roll across the land */
  const HEAVY = { rocket: .8, rail: 1, tube: 1, chargefire: 1, acannon: .6, gl: .35, kestrel: .8, atgun: 1 };
  const F = { t: -9, n: 0, sup: false, tail: null, due: [], caseT: 0 }; // the running burst; due = casings still in the air
  function shoot(name) {
    const D = GUN[name], p = G.player, w = inPlay() && !p.mech && !p.car && !p.emp ? curWeapon() : null, mine = !!w && w.def.sound === name, now = AU.ctx.currentTime, quiet = mine && gunSuppressed(w.def);
    if (!has(D.g)) return false;
    F.n = now - F.t < (mine ? Math.max(.14, w.def.rate * 2.2) : .14) ? F.n + 1 : 1; F.t = now;
    if (quiet && has(D.sup)) { s(D.sup, D.v * .62, j(.05)); if (D.punch) s('punch', D.punch * .3, 1.3); }
    else {
      s(D.g, D.v * (D.auto && F.n > 1 ? rnd(.88, 1) : 1), rnd(D.r[0], D.r[1]));
      if (D.punch) s('punch', D.punch * (D.auto && F.n > 3 ? .7 : 1), j(.06));
    }
    if (!mine) { if (!inPlay()) s(D.tail[0], D.tail[1], D.tail[2] || 1, .06); return; }
    const left = w.ammo / Math.max(1, w.def.mag), last = w.def.mag > 5 && left < .22 ? 1 - left / .22 : 0; // the magazine runs dry: the action rattles louder and higher
    s(D.mech, D.mv * (quiet ? 1.5 : 1) * (1 + 1.8 * last) * rnd(.7, 1.15), (1 + .22 * last) * j(.05), D.md || .012);
    if (w.ammo === 0 && w.def.mag > 1) s('lock', .16, j(.04), .055); // locked open on the empty magazine
    F.sup = quiet; F.tail = D; F.big = D.big || 0;
    if (D.case && now > F.caseT && F.due.length < 5) { F.caseT = now + rnd(.085, .15); F.due.push([now + rnd(.36, .52), D.case, p.x + Math.cos(p.ang + 1.6) * 26, p.y + Math.sin(p.ang + 1.6) * 26]); }
  }
  /* the shot's echo over the land: once, after the last round of a burst. D = the gun, k = how long the burst was (0..1) */
  function tail(D, k) {
    const T = D.tail, at = AU.mix.where, v = T[1] * (.7 + .5 * k), big = D.big || 0; let r = T[2] || 1;
    if (at === 'canyon') { s(T[0], v * 1.1, r); s(T[0], v * .75, r * .93, .15, 0, .4); s(T[0], v * .45, r * .87, .31, 0, .4); if (big) s('tail_big', .13 * big, 1.05, .1); } // walls throw it back
    else if (at === 'base') { s(T[0], v * 1.1, r * 1.08, 0, 0, .34); s('tail_far', v * .45, 1.1, .06, 0, .5); }
    else { s(T[0], v * .8, r); s('tail_far', v * .8, j(.06) * (big ? .85 : 1), .07); if (big) s('tail_big', .12 * big, j(.05), .05); }
  }
  const defs = {};
  for (const n in GUN) defs[n] = () => shoot(n);
  for (const n in HEAVY) defs[n] = (a, x) => { const k = HEAVY[n]; if (x == null) { s('punch', .3 * k, j(.06)); s('tail_big', .16 * k, j(.05), .09); } return false; };
  defs.guntail = D => { if (D) tail(D, Math.min(1, F.n / 8)); };
  defs.casing = (kind, x, y) => {
    const g = ground(x, y), h = HARD[g] || 0; if (kind === 'hull') { s('hull', h ? .3 : .16, j(.06)); return; }
    if (g === 'water' || g === 'mud') { s('brass_soft', .12, .8); return; }
    if (Math.random() < h) s('brass', g === 'gravel' ? .1 : .16, j(.08)); else s('brass_soft', g === 'snow' ? .08 : .14, j(.1));
  };

  /* ---- reloading, handling ---- pieces around the picked reload, timed to end as the gun is ready */
  defs.reload = id => {
    const p = G.player, live = inPlay() && p.reloadT > 0, d = (live && curWeapon().def) || WEAPONS[id] || WEAPONS.rifle, T = live ? p.reloadMax : d.reload || 1.5, snd = d.sound;
    const rec = (g, len, lo, hi, v) => { const r = clamp(len / T, lo, hi); K.smp(g, v, r, Math.max(0, T - len / r - .03)); return T - len / r; };
    if (!GUN[snd] || !has('magout')) { if (live && has('pouch')) { s('pouch', .13, .9, .05); if (d.heavy) s('rig', .12, .9, T * .45); } return false; }
    if (snd === 'shotgun') { if (!K.has('shell', 'rack')) return false; const n = 4; s('pouch', .16, 1, .02); for (let i = 0; i < n; i++) K.smp('shell', .5 * rnd(.85, 1.05), rnd(.93, 1.1), .12 + i * (T - .75) / n); K.smp('rack', .6, j(.03), T - .5); return; }
    if (snd === 'revolver') { if (!K.has('reloadPistol')) return false; s('lock', .22, .85, .05); for (let i = 0; i < 3; i++) s('brass', .1, rnd(.72, .85), .32 + i * .07); s('pouch', .15, 1, .5); rec('reloadPistol', 1.27, .8, 1.3, .55); return; }
    if (d.side) { if (!K.has('reloadPistol')) return false; const t = rec('reloadPistol', 1.27, .8, 1.3, .55); if (t > .2) s('magout', .14, 1.15, .03); return; }
    if (!K.has('reloadRifle')) return false;
    const t = rec('reloadRifle', 1.33, snd === 'mg' ? .78 : .85, 1.15, .6);
    if (snd === 'mg') { s('lock', .24, .72, .12); s('magout', .2, .75, .4); s('belt', .15, 1, Math.max(.7, t - .6)); s('mechh', .2, .75, T - .2); }
    else { s('magout', t > .12 ? .2 : .1, snd === 'smg' ? 1.1 : .97, .03); if (t > .35) s('pouch', .16, 1, t - .22); if (snd === 'dmr') s('bolt', .15, 1, T - .42); }
  };
  defs.empty = () => { if (!has('dry')) return false; s('dry', .22, j(.04)); };
  defs.equip = (a, x) => { if (!has('draw')) return false; if (!inPlay()) { s('draw', .3, j(.04)); return; } const d = x == null && curWeapon().def; if (d && (d.heavy || d.w2)) s('drawh', .26, j(.05)); else s('draw', d && d.side ? .2 : .25, d && d.side ? 1.12 : j(.05)); };
  defs.nade = () => { if (!has('pin')) return false; s('pin', .17, j(.05)); s('lunge', .24, j(.08), .09); };
  defs.throw = () => { s('lunge', .18, j(.08)); return false; };
  defs.swing = () => { s('cloth', .1, 1.2); return false; };
  defs.stim = () => { s('breath_in', .24, 1.02, .12); s('breath_out', .26, .95, .75); return false; };

  /* ---- the soldier's body ---- */
  const wt = () => { const a = armourWt(); return a === ARMOUR_WT.heavy ? 2 : a === ARMOUR_WT.light ? 0 : 1; };
  const VOL = { gravel: .95, soil: 1.05, snow: 1, ice: .8, mud: .8, water: .8, metal: .75 }; let foot = 0;
  defs.step = n => {
    const p = G.player; if (!has('st_gravel') || !p) return false;
    const k = n || 1, run = k > 1.2, sneak = k < .7, m = wt(), g = ground(p.x, p.y); foot++;
    const v = .13 * VOL[g] * (run ? 1.4 : sneak ? .34 : 1) * [.85, 1, 1.22][m];
    s('st_' + g, v * rnd(.8, 1.1), (sneak ? .94 : 1) * [1.05, 1, .93][m] * (foot & 1 ? 1.02 : .98) * j(.035));
    if (g === 'metal' && G.world.pal.weather === 'snow') s('st_snow', v * .3, 1.1); // snow on the plates
    if (run && foot % 3 === 0 && g !== 'water' && g !== 'metal') s('scuff', v * .5, j(.08), .05);
    if (run ? foot & 1 : !sneak && foot % 3 === 0) s(m === 2 ? 'rig' : m === 1 ? 'rigl' : 'cloth', (run ? .05 : .03) * [.9, 1, 1.2][m], j(.08), .04); // straps and plates, by armour
  };
  /* k: 'dive' leaving the ground, 'slide' meeting it, 'up' back on his feet, 'fall' thrown down by a blast or landing hard */
  defs.body = k => {
    const p = G.player, g = ground(p.x, p.y), m = wt();
    if (k === 'dive') { s('lunge', .26, j(.06)); s('st_' + g, .13, .9); s(m ? 'rig' : 'cloth', .12, j(.08), .03); }
    else if (k === 'slide') { s('fall', .3, [1.12, 1, .9][m] * j(.04)); if (g === 'water' || g === 'mud') s('st_' + g, .3, .72); else if (g !== 'metal') s('slide', g === 'gravel' ? .2 : .11, g === 'gravel' ? 1 : .75); else s('st_metal', .3, .75); }
    else if (k === 'up') { s('cloth', .1, j(.08)); if (m) s('rig', .08, j(.08), .05); s('st_' + g, .1, 1, .12); }
    else { s('fall', .32, [1.08, .97, .86][m] * j(.04)); s('st_' + g, .25, .75); s('rig', .12, .85, .06); }
  };
  defs.jump = () => { s('burst', .4, j(.05)); return false; };
  defs.jumpland = () => { if (!has('fall')) return false; defs.body('fall'); s('punch', .18, 1.1); };
  defs.breath = k => { s(k === 'hurt' ? 'breath_hurt' : k === 'in' ? 'breath_in' : 'breath_out', (k === 'hurt' ? .17 : .2) * B.vol, j(.04)); };

  /* ---- being hit ---- G.lastHit names the cause; the voice only on real damage, at most every half second */
  const kindOf = c => { c = c || ''; return /fire|flame|napalm|laser|burn|whirl/i.test(c) ? 'fire' : /acid|bile|spit|rain|pool|gas/i.test(c) ? 'bile' : /blow|blast|crash|charge\b|mine|rocket|shell|strike|bomb|grenade|geyser|launcher|^your |mound|fall/i.test(c) && !/Cantor/.test(c) ? 'blast' : G.faction === MACH_ID ? 'bolt' : 'claw'; };
  const B = { hp: 100, voiceT: 0, quiet: 0, nextT: 0, out: false, vol: 0, winded: false, dive: 0, prone: 0, rag: 0, dead: false, reload: 0, cur: 0 };
  function voice(lost, now) { if (now < B.voiceT || lost < 3) return; B.voiceT = now + rnd(.45, .8); B.nextT = Math.max(B.nextT, now + .7); s(lost >= 22 ? 'pain_big' : 'pain', clamp(.2 + lost * .008, .2, .42), j(.06), .03); }
  defs.hurt = () => {
    const p = G.player; if (!has('hk_claw') || !p) return false;
    const lost = Math.max(0, B.hp - p.hp), k = kindOf(G.lastHit), v = clamp(.4 + lost * .022, .45, 1); B.hp = p.hp;
    if (k === 'claw') { s('hk_claw', .42 * v, j(.08)); s('cloth', .1, 1.2); }
    else if (k === 'bolt') { s('hk_plate', .42 * v, j(.08)); s('metal', .1 * v, 1.3); }
    else if (k === 'bile') { K.smp('el_acid', .3 * v, j(.1)); s('hk_claw', .16 * v, .8); }
    else if (k === 'fire') { K.smp('el_flameon', .22 * v, 1.15 * j(.08)); }
    else { s('hk_blast', .5 * v, j(.05)); s('hk_plate', .2 * v, .85); }
    if (p.hp > 0) voice(lost, AU.ctx.currentTime);
  };
  defs.grunt = l => { s(l > 20 ? 'pain_big' : 'pain', .26, j(.06)); };
  defs.injury = () => { s('pain_big', .36, j(.04), .06); B.voiceT = AU.ctx.currentTime + .9; return false; };
  defs.pdeath = () => { if (!has('death')) return false; s('death', .55, j(.05)); s('fall', .4, .9, .5); s('rig', .16, .8, .56); };
  defs.shieldhit = (a, x) => { if (x != null || !K.has('el_shieldhit')) return false; K.smp('el_shieldhit', .28, [.82, .92, 1.02, 1.14][Math.random() * 4 | 0] * j(.03)); s('hk_plate', .12, 1.25); };

  /* ---- rounds landing ---- */
  defs.landed = (g, x, y) => {
    const v = rnd(.55, .85);
    if (g === 'rock') { s('rock', .3 * v, j(.12)); if (Math.random() < .1) s('ric', .11, j(.12), .01); }
    else if (g === 'metal') { s('metal', .3 * v, j(.1)); if (Math.random() < .15) s('ric', .12, j(.12), .01); }
    else if (g === 'ice') { s('icehit', .3 * v, j(.12)); s('rock', .1 * v, 1.2); }
    else if (g === 'snow') s('snowhit', .28 * v, j(.12));
    else if (g === 'water') s('st_water', .2 * v, 1.45 * j(.12));
    else if (g === 'mud') s('st_mud', .2 * v, 1.35 * j(.12));
    else s('dirt', (g === 'gravel' ? .28 : .24) * v, (g === 'gravel' ? 1.12 : .9) * j(.1));
  };
  defs.stonehit = (a, x, y) => {
    if (x == null || !has('rock') || !G.world) return false;
    const w = G.world; if (w.gates && w.gates.some(q => near(q.blocks, x, y, 26))) defs.landed('metal', x, y); else if (rockHit(x, y, 6)) { defs.landed('rock', x, y); if (w.pal.weather === 'snow') s('snowhit', .14, 1.15); } else defs.landed(w.h25 ? 'rock' : ground(x, y), x, y);
  };
  defs.ping = (a, x) => { if (x != null) { if (G.faction === 'bugs' || !G.faction) s('chitin', .2, j(.12)); if (Math.random() < .2) s('ric', .15, j(.12), .008); } return false; }; // armour: the picked smack, a crack of shell, now and then the round sings off
  defs.whiz = (fast, x, y) => { if (fast) { s('crackby', .36, j(.08)); s('whiz', .2, 1.15 * j(.1), .01); } else s('whiz', .2, .68 * j(.08)); };

  /* ---- hit confirmation ---- small and dry, climbing with the kill chain */
  defs.killtick = n => { if (!has('ui_kill')) return false; s('ui_kill', .26, Math.pow(2, (Math.min(n || 1, 8) - 1) / 12)); };
  defs.crit = (a, x) => { if (!has('ui_crit')) return false; if (x != null) K.smp('squelch', .38, rnd(.85, 1.05)); s('ui_crit', .2, j(.02)); };

  /* ---- menus and interface ---- switches, keys and relays; the four arrows of a code share one relay at four pitches */
  const DIR = { D: 0, L: 1, R: 2, U: 3 };
  defs.beep = (n, x) => {
    if (!has('ui_sel')) return false;
    if (x != null) { s('ui_sel', .2, .85); return; }
    const code = inPlay() && (G.termPanel ? G.termPanel.input : CM.input);
    if (code && n === code.length) { s('ui_code' + DIR[code[n - 1]], .27 + .015 * Math.min(6, n), 1); return; }
    if (n === 3) s('ui_conf', .28, j(.02)); else if (n === 2) s('ui_tab', .22, j(.03)); else if (n === 0 && !inPlay()) s('ui_nav', .16, j(.05)); else s('ui_sel', .16, j(.03));
  };
  defs.err = () => { if (!has('ui_err')) return false; s('ui_err', .3, j(.02)); };
  defs.lock = n => { if (!has('ui_lock')) return false; if (n && !inPlay()) s('ui_conf', .28, 1.05); else s('ui_lock', .45, 1, .035); };
  defs.ready = () => { if (!has('ui_ready')) return false; s('ui_ready', .27, 1); };
  defs.done = () => { if (!has('ui_done')) return false; s('ui_done', .38, 1); };
  defs.tick = () => { if (!has('ui_tick')) return false; s('ui_tick', .16, j(.06)); };
  defs.pickup = () => { if (!has('ui_pick')) return false; if (inPlay()) s('ui_pick', .28, j(.05)); else s('ui_buy', .36, 1); };
  AU.def(defs);

  AU.family({ guntail: 'tail', casing: 'brass', landed: 'land', whiz: 'near', body: 'kit', breath: 'breath', grunt: 'self' });
  Object.assign(AU.mix.families, { tail: { prio: 1.7, cap: 2, range: 1500, near: 300, bus: 'own' }, brass: { prio: .5, cap: 3, range: 700, near: 240, bus: 'fx' }, land: { prio: 1, cap: 4, range: 1100, near: 200, bus: 'fx' },
    near: { prio: 2, cap: 3, range: 900, near: 300, bus: 'fx' }, breath: { prio: 1.6, cap: 1, range: 900, near: 300, bus: 'own' } });
  AU.gain({ heart: .7 });
  AU.gap({ guntail: .05, casing: .05, landed: .07, whiz: .07, body: .1, breath: .25, beep: .03, tick: .03, stonehit: .055, empty: .1 });

  /* ---- watching ---- */
  AU.hook((dt, mood, now) => {
    if (!asked) fetchAll();
    const p = G.player; if (!inPlay() || !mood.live) return;
    if (F.tail && (now - F.t > .24 || (!mouse.down && now - F.t > .05) || now - F.t > curWeapon().def.rate * 1.5)) { const D = F.tail; F.tail = null; if (!F.sup) AU.play('guntail', D); }
    for (let i = F.due.length - 1; i >= 0; i--) if (now > F.due[i][0]) { const c = F.due[i]; F.due.splice(i, 1); if (now - c[0] < .3) AU.play('casing', c[1], c[2], c[3]); }
    bullets(p);
    if (B.p !== p) { B.p = p; B.hp = p.hp; B.quiet = 0; }
    if (p.dead) { B.dead = true; B.hp = 100; return; }
    if (B.dead) { B.dead = false; B.dive = B.prone = B.rag = 0; B.quiet = 0; }
    // his body
    if (p.diveT > 0 && !(B.dive > 0)) AU.play('body', 'dive'); else if (p.proneT > 0 && !(B.prone > 0)) AU.play('body', 'slide'); else if (B.prone > 0 && !(p.proneT > 0) && !(p.diveT > 0)) AU.play('body', 'up');
    if (B.rag > 0 && !(p.ragT > 0)) AU.play('body', 'fall');
    if (B.reload > .05 && B.cur !== p.cur) hush('reload', now); // the gun went away before it was loaded
    B.dive = p.diveT; B.prone = p.proneT; B.rag = p.ragT; B.reload = p.reloadT; B.cur = p.cur;
    // fire, gas and acid come without a call: a grunt every so often
    if (p.hp < B.hp) { B.quiet += B.hp - p.hp; if (B.quiet > 9 && now > B.voiceT) { AU.play('grunt', B.quiet); B.voiceT = now + rnd(1.3, 2.2); B.quiet = 0; } } else B.quiet = Math.max(0, B.quiet - dt * 4); B.hp = p.hp;
    // breath: out of stamina until it is back over 45 %, laboured below 35 health
    if (p.stam < .22) B.winded = true; else if (p.stam > .45) B.winded = false;
    if (now > B.nextT && !p.mech && !(p.dropT > 0) && !(p.ragT > 0)) {
      if (B.winded) { B.vol = clamp(1.25 - p.stam * 1.6, .5, 1.2); B.out = !B.out; AU.play('breath', B.out ? 'out' : 'in'); B.nextT = now + rnd(.4, .5) + p.stam * .35; }
      else if (p.hp < 35) { B.vol = clamp(1.3 - p.hp / 50, .6, 1.2); AU.play('breath', 'hurt'); B.nextT = now + rnd(1.7, 2.3) + p.hp * .02; }
    }
  });
  function hush(name, now) { for (const o of AU.mix.voices) if (o.name === name && o.end > now) { o.ch.g.gain.setTargetAtTime(0, now, .025); for (const q of o.srcs) try { q.stop(now + .15); } catch (e) {} } }
  /* rounds that reach the end of their flight land on the ground; enemy rounds that pass close by are heard */
  function bullets(p) {
    for (let i = 0; i < BULLETS.length; i++) {
      const b = BULLETS[i];
      if (!b.on) {
        if (b._a) { b._a = false; if (!b.blast && !b.flame && x0(b)) { if (b.from !== 1) { if (b.life <= 0 && !b.g && Math.random() < (b.from ? .35 : .8)) AU.play('landed', ground(b.x, b.y), b.x, b.y); } else if (b.wall && G.faction === MACH_ID) AU.play('landed', 'rock', b.x, b.y); } }
        continue;
      }
      if (!b._a || b.life > b._l) { b._a = true; b._d = 1e9; b._w = false; } b._l = b.life;
      if (b.from === 1 && !b._w && !p.dead) {
        const d = Math.hypot(b.x - p.x, b.y - p.y); if (d > b._d && b._d < 80) { b._w = true; const v = Math.hypot(b.vx, b.vy); AU.play('whiz', v > 480, b.x, b.y); } b._d = d;
      }
    }
  }
  const x0 = b => b.x > 0 && b.y > 0 && b.x < G.world.W && b.y < G.world.H;
  AU.onReset(() => { F.t = -9; F.n = 0; F.tail = null; F.due.length = 0; F.caseT = 0; B.nextT = 0; B.voiceT = 0; B.dive = B.prone = B.rag = B.reload = B.quiet = 0; B.winded = false; B.hp = G.player ? G.player.hp : 100; });
  AU.player = { groups: N, ground, guns: GUN };
})();
