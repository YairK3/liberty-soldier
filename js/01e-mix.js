/* ---------- audio: the mix ----------
   Decides which sounds matter, how far they carry, and what makes room for what. The machinery (voices, buses, ducks, limiter, reverb places) is in
   01a-audio.js; this file holds the tables and the behaviour on top. docs/audio/mix.md explains both. */
(() => {
  const M = AU.mix, F = M.families;
  /* Families. prio: 3 is never dropped, 2+ keeps its level in a crowd, below that a crowd thins out. cap: voices at once. far / near: where it is gone / still
     at full volume (world units; half a screen is roughly 500 x 300). bus: fx, own, big or warn (diagram at the top of 01a). */
  const fam = (name, prio, cap, range, near, bus, o) => { F[name] = Object.assign({ prio, cap, range, near, bus }, o); };
  fam('gun', 3, 6, 1700, 300, 'own');            // the soldier's guns, and what he drives or mans
  fam('kit', 2.6, 5, 1500, 300, 'own');          // reloads, throws, stims, melee
  fam('self', 3, 4, 1500, 300, 'warn');          // his pain, heartbeat, low magazine
  fam('warn', 3, 6, 2000, 420, 'warn');          // something is about to hurt you
  fam('ui', 2.8, 5, 1900, 400, 'warn');          // codes, objectives, menus
  fam('blast', 2.7, 9, 3800, 380, 'big', { big: 1 });
  fam('air', 2.2, 5, 3000, 420, 'fx');           // jets, whistles, pods, dropships
  fam('strat', 2.1, 5, 2200, 340, 'fx');         // things you called in
  fam('ally', 1.7, 6, 2300, 240, 'fx');          // sentries, mortars, the guard dog
  fam('foegun', 1.9, 6, 1900, 260, 'fx');        // bolts, orbs, rockets fired at you
  fam('call', 2, 4, 2100, 280, 'fx');            // roars, screeches, growls
  fam('mark', 2.4, 3, 1500, 500, 'own');         // hit confirmation: kill tick, crit
  fam('hit', 1.2, 6, 1300, 220, 'fx');
  fam('die', 1.4, 6, 1500, 220, 'fx');
  fam('step', .8, 4, 1200, 160, 'fx');
  fam('voice', .9, 3, 1300, 200, 'fx');          // chitter and other chatter
  fam('world', 1.3, 5, 1500, 220, 'fx');         // machinery, doors, hazards
  fam('misc', 1.5, 6, 1700, 260, 'fx');
  const put = (f, names) => AU.family(Object.fromEntries(names.split(' ').map(n => [n, f])));
  put('gun', 'shot smg shotgun dmr pistol revolver mpistol mg rocket rail flame flameon flameoff arc chargefire tube acannon gl hmg atgun mechgun rovergun kestrel');
  put('kit', 'reload railcharge chargeready equip empty throw nade smoke swing slash punch acclip acbolt sinkout sinkin vent tubedrop stim jump jumpland step cough empmount mechboot mechstep roverstart skid ram crash pavise');
  put('self', 'hurt injury pdeath heart lowmag shieldbreak pavbreak overheat roverhot shieldhit');
  put('warn', 'chargewarn siren alarm minetrip bugcall machinecall codacall dropalarm lockon chargetick meteorfall landwarn armed fracture');
  put('ui', 'beep err lock ready pickup done tick upload sting victory lose locktone locked pingmark pingtag rescue');
  put('blast', 'boom bigboom nuke meteorhit lance cluster heavy podland zap');
  put('air', 'jet strafe precision napalm barrage creep whistle pod podfall dropship heron laserup');
  put('strat', 'beacon beaconland podopen deploy supply gas stun flare veil mines minearm shieldup shielddown wallup doors');
  put('ally', 'sentry mortar rsentry dog arczap');
  put('foegun', 'bolt hbolt acid orb rlaunch orbcharge spinup blink');
  put('call', 'roar growl screech heavygrowl heavyservo riftopen');
  put('mark', 'killtick crit');
  put('hit', 'hit ping metalhit stonehit stagger cshield wallhit');
  put('die', 'die mdie cdie cpop yelp');
  put('step', 'mstep cstep servo');
  put('voice', 'chitter chime');
  put('world', 'rumble fabpress gust cshup');
  /* a sound nobody listed is sorted by its name, so 'el_brutestep' or 'titandie' already behave */
  const RULES = [[/^(ui|menu|obj|code|card)|click|hover/, 'ui'], [/warn|alarm|alert|siren|telegraph|windup/, 'warn'], [/boom|blast|explo|nuke/, 'blast'], [/die$|death|gore|corpse|squish/, 'die'],
    [/step|foot|leg|skitter$|scuttle/, 'step'], [/hit|impact|ricochet|ping|flesh/, 'hit'], [/roar|scream|screech|growl|howl/, 'call'], [/chitter|voice|idle|click|purr|hiss$/, 'voice'],
    [/reload|mag|bolt$|casing|shell|sling|equip|swap|throw|cloth|breath|dive|roll|land$/, 'kit'], [/shot|gun|fire$|cannon|rifle|tail$/, 'gun'], [/jet|fly|pass|drop|pod|fall/, 'air'],
    [/sentry|turret|mortar|dog/, 'ally'], [/rock|wind|thunder|door|engine|debris/, 'world']];
  M.classify = n => { for (const [re, f] of RULES) if (re.test(n)) return f; return null; };
  M.max = 34;
  AU.range({ sentry: 2600, mortar: 2800, rsentry: 2800, roar: 3000, nuke: 9000, meteorhit: 3400, heavystep: 1900, titanstep: 2600, bugcall: 2600, machinecall: 2600, codacall: 2600, dropalarm: 3000,
    dropship: 3600, meteorfall: 2600, screech: 2400, rumble: 2600, killtick: 3000, crit: 1800, siren: 3000, zap: 3200, heron: 3600 });
  AU.prio({ nuke: 3, bigboom: 3, step: 1.2, cough: 1.6, tick: 2.2, arczap: 2, shieldhit: 2.2, pavise: 2.2, stagger: 1.6, roar: 3 });
  AU.gap({ hurt: .14 });
  AU.gain({ chitter: .8, hit: .85, ping: .8, metalhit: .9, die: .9, mstep: .8, servo: .7, acid: .85 });

  /* ---- occlusion ---- how much rock or cliff lies between the camera's middle and a sound: 0..1, cached per 160-unit square, at most 4 new lines per 50 ms */
  const OC = new Map(); let ocT = 0, ocN = 0, ocX = 0, ocY = 0;
  M.occlude = (x, y, d, now) => {
    if (G.state !== 'play' || !G.world || !G.player || d > 2000) return 0;
    const c = G.cam; if (Math.hypot(c.x - ocX, c.y - ocY) > 110 || OC.size > 400) { OC.clear(); ocX = c.x; ocY = c.y; }
    const k = Math.floor(x / 160) * 8192 + Math.floor(y / 160); let v = OC.get(k); if (v != null) return v;
    if (now - ocT > .05) { ocT = now; ocN = 0; } if (++ocN > 4) return 0;
    v = blocked(c.x, c.y, x, y, d); OC.set(k, v); return v;
  };
  function blocked(x0, y0, x1, y1, d) { // small stones don't stop sound: only rocks of 34+ units, and in 2.5D ground that rises between the two ends
    const n = Math.min(24, Math.max(2, d / 45 | 0)), h = G.world.h25, top = h ? Math.max(h25At(x0, y0), h25At(x1, y1)) + 45 : 0; let v = 0;
    for (let i = 1; i < n && v < 1; i++) {
      const f = i / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f;
      if (h && h25At(x, y) > top) v += .4;
      const L = rocksAt(x, y); if (L) for (const r of L) if (r.r >= 34 && d2(x, y, r.x, r.y) < r.r * r.r * .8) { v += .5; break; }
    }
    return Math.min(1, v);
  }

  /* ---- the place you stand in ---- looked up twice a second: walls on opposite sides = canyon, big rocks or buildings close by = base, else open */
  const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]), hitD = new Array(8);
  const BIO = { frost: [7600, 1.15], ash: [4200, .7], hive: [3000, .85] }; // reverb brightness (Hz) and amount: ice rings, ash swallows, the hive is damp
  let placeT = 0, bio = null;
  function whereAmI() {
    const w = G.world, p = G.player, h = w.h25, base = h ? h25At(p.x, p.y) : 0; let near = 0;
    for (let i = 0; i < 8; i++) {
      hitD[i] = 0;
      for (const r of [90, 170, 260, 360]) {
        const x = p.x + DIRS[i][0] * r, y = p.y + DIRS[i][1] * r; let wall = h && h25At(x, y) > base + 40;
        if (!wall) { const L = rocksAt(x, y); if (L) for (const k of L) if (k.r >= 30 && d2(x, y, k.x, k.y) < k.r * k.r * 1.3) { wall = true; break; } }
        if (wall) { hitD[i] = r; near++; break; }
      }
    }
    let pairs = 0; for (let i = 0; i < 4; i++) if (hitD[i] && hitD[i + 4] && hitD[i] + hitD[i + 4] < 640) pairs++;
    if (pairs >= 2 || (pairs && near >= 5) || (h && base < -30)) return 'canyon';
    const by = (l, r) => l && l.some(q => d2(p.x, p.y, q.x, q.y) < r * r);
    return near >= 3 || by(w.outposts, 320) || by(w.terminals, 220) || by(w.nests, 260) || by(w.props, 130) ? 'base' : 'open';
  }

  /* ---- who makes room for whom ---- */
  let gunT = 0, gunOn = 0, blastE = 0, blastT = 0, ringT = -9;
  M.onStart((o, I, now) => {
    if (I.big && o.name !== 'podland') {
      blastE *= Math.exp(-(now - blastT) / 1.2); blastT = now; // energy of the last blasts: the first of a salvo ducks deep, the rest only hold it, so nothing pumps
      const s = Math.min(1, o.v * (o.name === 'nuke' || o.name === 'lance' ? 1.6 : o.name === 'boom' ? .7 : 1)) / (1 + blastE * .8); blastE += s;
      if (s > .15) { M.duck('music', 1 - .5 * s, .18 + .2 * s, .5, .02); M.duck('amb', 1 - .7 * s, .3, .6, .02); M.duck('fx', 1 - .5 * s, .1 + .1 * s, .22, .01); M.duck('own', 1 - .2 * s, .08, .15, .01); }
      const p = G.player;
      if (p && G.state === 'play' && o.v > .9 && o.name !== 'boom' && o.d < 150 && now - ringT > 9) { ringT = now; ring(now); }
    } else if (I.urgent && I.fam !== 'self') { M.duck('music', .62, .4, .5, .03); M.duck('fx', .7, .3, .35, .03); }
    else if (o.name === 'pdeath') { M.duck('music', .5, 1.2, 1.5, .05); M.duck('fx', .55, .8, 1, .05); }
    else if (I.fam === 'gun' && o.name !== 'flameoff') {
      if (now - gunT > .5) gunOn = now; gunT = now;
      if (now - gunOn > 1) M.duck('music', .78, .35, .9, .25); // a long burst leans on the music
    }
  });
  function ring(now) { // ears ringing for a moment after a big blast right next to you: quiet, and softer again for players who turned the flashes down
    const c = AU.ctx, a = SAVE.acc || {}, k = a.flash == null ? 1 : +a.flash; if (!(k > 0)) return;
    const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 5900; g.gain.setValueAtTime(0, now + .12); g.gain.linearRampToValueAtTime(.011 * k, now + .3); g.gain.setTargetAtTime(0, now + .5, .4);
    o.connect(g); g.connect(AU.kit.alerts); o.start(now + .1); o.stop(now + 2.6);
  }

  AU.hook((dt, mood, now) => {
    if (now < placeT || !G.world || !G.player || !mood.live) return; placeT = now + .5;
    M.place(whereAmI(), 1.6);
    if (mood.biome !== bio) { bio = mood.biome; const b = BIO[bio] || [5000, 1]; M.tone.frequency.setTargetAtTime(b[0], now, .3); M.tone.Q.value = .5; M.verb.setTargetAtTime(M.LEVEL.verb * b[1], now, .3); }
  });
  AU.onReset(() => { OC.clear(); gunT = gunOn = blastE = blastT = 0; placeT = 0; ringT = -9; });
})();
