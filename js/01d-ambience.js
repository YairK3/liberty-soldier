/* ---------- audio: planet, time of day and weather ambience ----------
   Takes over AU.mod.ambience (API at the end of 01a-audio.js). Everything is recorded: sounds/amb/, built by tools/sound/ambience.py.
   - TRACKS: looped beds. ambWant() says how loud each should be right now, from the game's state; this file fetches, fades and drops them. Only what the
     running mission needs is held (AMB.mb() <= AMB.MAX). Place beds (nests, lava...) follow the nearest one and are panned.
   - SPOTS: single far-off events around the soldier. One take is fetched at a time, a few seconds ahead, and dropped after it played.
   - hazards: thunder on the lightning flashes, rock falls in a tremor, hiss and burst of the geysers.
   docs/audio/ambience.md explains the levels. Tests: tests/audio-ambience.mjs. */
const AMB = (() => {
  const DIR = 'sounds/amb/', MAX = 40, MBS = .3365; // MB per second of 32-bit stereo at 44.1 kHz
  /* gain of each bed (every file is at -24 LUFS) and, for places, how far it carries */
  const BED = { day: .5, night: .5, fog: .62, blizzard: 1.7, ashstorm: 1.7, duststorm: 1.7, ion: 1.1, rain: 1.35, heat: .24, ship: .16 };
  const TRIM = { hive: 1.35, ash: .95, frost: 1.3 }; // the ash wind carries more low end
  const PLACE = { brood: [.75, 850, 120], works: [.9, 950, 130], lava: [.62, 520, 60], acid: [.5, 460, 50], maw: [.75, 560, 60], hum: [.42, 420, 60], whirl: [1.15, 1300, 90] };
  /* spots per planet: group: [takes, level, weight by day, weight by night, nearest, farthest] */
  const SPOTS = {
    hive: { howl: [4, .6, 1, .6, 900, 1800], toad: [3, .5, .5, 1.4, 500, 1200], hoot: [3, .45, .3, 1.4, 600, 1500], bellow: [3, .6, .8, .8, 800, 1700], shriek: [3, .42, .8, .7, 700, 1700], rasp: [4, .3, 1.3, .9, 350, 900], gurgle: [3, .6, .9, .7, 350, 800], squelch: [4, .42, 1.2, .8, 300, 700] },
    ash: { eruption: [4, .9, 1.2, 1.4, 1000, 2000], creak: [4, .55, 1.1, 1, 400, 1100], rockfall: [4, .55, .9, .7, 600, 1500], pebbles: [3, .5, 1.2, .8, 300, 800], moan: [3, .5, .4, .9, 1000, 1900], windhowl: [3, .5, 1, 1.2, 500, 1300] },
    frost: { iceboom: [4, .9, 1.1, 1.4, 700, 1800], calving: [2, .6, .5, .4, 1200, 2000], groan: [5, .5, 1.2, 1.4, 500, 1400], icecrack: [4, .42, 1.2, 1, 350, 1000], slump: [2, .6, .7, .5, 500, 1300], windhowl: [3, .5, 1, 1.2, 500, 1300], moan: [3, .45, .25, .7, 1100, 1900] },
  };
  const NEAR = { brood: { gurgle: [3, .5], squelch: [4, .4] } }; // extra wet movement right at a living nest
  const KEEP = { ion: { thunder: 4 }, tremor: { rockfall: 4, pebbles: 3, quake: 1 }, cryo: { steam: 2, geyser: 2 }, acidrain: { squelch: 4 } }; // takes a hazard needs at a moment's notice
  const T = {}, kept = {}; // running or loading tracks by name; hazard takes by group
  let world = null, biome = null, tickT = 0, nearT = 0, near = {}, gust = 1, gustTo = 1, gustT = 0, next = null, lastG = [], lastT = [], nestT = 0, nestN = null, thunderT = 0, quakeOn = false, dripT = 0, dripN = 0, failed = false, on = false, tuned = false;

  /* ---- what should play ---- pure: s = { biome, dark, weather, dens, gust, storm, rain, ion, heat, fight, dead } -> { file: level } */
  function ambWant(s) {
    const w = {}; if (!s.biome) return { ship: BED.ship };
    const tr = TRIM[s.biome] || 1, wx = s.weather === 'fog' ? s.dens : s.weather === 'blizzard' ? .55 + .45 * s.dens : s.weather ? s.storm : 0;
    let k = 1 - .15 * Math.min(1, s.fight || 0); if (s.dead) k *= .45;
    const under = 1 - (s.weather === 'fog' ? .35 * wx : .6 * wx) - .35 * Math.max(s.rain || 0, s.ion || 0), a = Math.min(1, Math.max(0, s.dark)) * Math.PI / 2;
    const d = Math.cos(a), n = Math.sin(a);
    if (d > .08) w[s.biome + '-day'] = BED.day * tr * d * under * k; if (n > .08) w[s.biome + '-night'] = BED.night * tr * n * under * k;
    if (s.weather && wx > .02) w[s.weather] = BED[s.weather] * wx * (s.gust == null ? 1 : s.gust) * k;
    if (s.ion) w.ion = BED.ion * s.ion * k; if (s.rain) w.rain = BED.rain * s.rain * k; if (s.heat) w.heat = BED.heat * k * (1 - .5 * s.dark);
    return w;
  }
  /* how muffled the planet's own bed is (Hz): fog close and dull, death duller */
  const ambTone = s => s.dead ? 650 : s.weather === 'fog' ? 1900 - 900 * s.dens : 18000;

  function state() {
    const w = G.world, h = G.hz, p = G.player; if (typeof dnState === 'function' && w.hour != null) dnState();
    const k = G.tut ? null : w.weather;
    return { biome, dark: w.hour == null ? 0 : DN.dark, weather: k || null, dens: WX.dens, storm: k && isStorm(k) ? Math.max(WX.gust, WX.warned ? .3 : .1) : 0, gust: k === 'fog' ? 1 : gust,
      ion: h && h.k === 'ion' ? h.on > 0 ? 1 : h.warned ? .35 : 0 : 0, rain: h && h.k === 'acidrain' && typeof TERR !== 'undefined' ? TERR.rainK || 0 : 0, heat: h && h.k === 'heat' ? 1 : 0,
      fight: (G.aggroN || 0) / 10, dead: !!(p && p.dead) };
  }

  /* ---- places ---- the nearest of each kind, four times a second: { kind: [x, y, level] } */
  function places() {
    const w = G.world, p = G.player, out = {}, put = (k, x, y, lv) => { const q = PLACE[k], d = d2(x, y, p.x, p.y); if (d < q[1] * q[1] && (!out[k] || d < out[k][3])) out[k] = [x, y, lv || 1, d]; };
    for (const n of w.nests) if (!n.dead) put(n.fab ? 'works' : 'brood', n.x, n.y);
    for (const q of w.pools) put('acid', q.x, q.y);
    for (const m of w.maws) put('maw', m.x, m.y);
    for (const t of w.terminals) put('hum', t.x, t.y);
    if (biome === 'ash') for (const c of w.cracks) if (d2(c.x, c.y, p.x, p.y) < 700 * 700) for (const l of c.lines) for (let i = 0; i + 1 < l.length; i += 4) put('lava', l[i], l[i + 1]);
    if (G.hz && G.hz.k === 'firewhirl' && typeof TERR !== 'undefined') for (const q of TERR.whirls) put('whirl', q.x, q.y);
    // the two closest kinds at a time, plus a fire whirl
    const ks = Object.keys(out).filter(k => k !== 'whirl').sort((a, b) => out[a][3] / PLACE[a][1] ** 2 - out[b][3] / PLACE[b][1] ** 2); for (const k of ks.slice(2)) delete out[k];
    return out;
  }

  /* ---- tracks ---- */
  function track(name) {
    let t = T[name]; if (t) return t;
    t = T[name] = { name, buf: null, src: null, g: null, v: 0, idle: 0 }; const c = AU.ctx;
    AU.kit.fetchBuf(DIR + name + '.ogg').then(b => {
      if (T[name] !== t) return; t.buf = b;
      const s = t.src = c.createBufferSource(); t.g = c.createGain(); t.f = c.createBiquadFilter(); t.f.type = 'lowpass'; t.f.frequency.value = 18000; t.g.gain.value = 0;
      s.buffer = b; s.loop = true; s.connect(t.f); t.f.connect(t.g);
      if (b.numberOfChannels === 1) { t.pan = c.createStereoPanner(); t.g.connect(t.pan); t.pan.connect(AU.kit.amb); } else t.g.connect(AU.kit.amb);
      s.start(0, Math.random() * b.duration);
    }).catch(e => { if (T[name] === t) t.bad = true; if (/-day|-night/.test(name)) failed = true; if (window.__auDebug) console.warn('sound amb/' + name + ':', e.message); });
    return t;
  }
  function drop(t, fade) {
    delete T[t.name]; if (!t.src) return; const now = AU.ctx.currentTime;
    t.g.gain.cancelScheduledValues(now); t.g.gain.setTargetAtTime(0, now, fade / 4); t.src.stop(now + fade); t.src.onended = () => { (t.pan || t.g).disconnect(); t.src = null; };
  }
  const size = b => b ? b.length * b.numberOfChannels * 4 / 1048576 : 0;
  const mb = () => { let s = next && next.buf ? size(next.buf) : 0; for (const k in T) s += size(T[k].buf); for (const g in kept) for (const b of kept[g]) s += size(b); return s; };
  function level(t, v, now, tc, fc, pan) {
    t.v = v; if (v > .001) t.idle = now; if (!t.g) return;
    t.g.gain.setTargetAtTime(v, now, tc); if (fc) t.f.frequency.setTargetAtTime(fc, now, .4); if (t.pan && pan != null) t.pan.pan.setTargetAtTime(pan, now, .15);
  }
  function hold(groups) { // the takes a hazard needs
    for (const g in kept) if (!groups || !groups[g]) { delete kept[g]; delete AU.kit.SMP['amb-' + g]; }
    if (groups) for (const g in groups) if (!kept[g]) { const L = kept[g] = []; for (let i = 0; i < groups[g]; i++) AU.kit.fetchBuf(DIR + g + '_' + i + '.ogg').then(b => { if (kept[g] === L) { L.push(b); AU.kit.SMP['amb-' + g] = L; } }).catch(() => {}); }
  }

  /* ---- spots ---- */
  const rnd = (a, b) => a + Math.random() * (b - a);
  function choose(bio, dark, rand = Math.random) { // weighted, but none of the last three groups and none of the last ten takes
    const S = SPOTS[bio], names = Object.keys(S).filter(g => !lastG.includes(g)), wt = g => S[g][2] * (1 - dark) + S[g][3] * dark;
    let r = rand() * names.reduce((s, g) => s + wt(g), 0), g = names[0]; for (const n of names) { r -= wt(n); if (r <= 0) { g = n; break; } }
    const free = Array.from({ length: S[g][0] }, (_, i) => g + '_' + i).filter(t => !lastT.includes(t)), all = free.length ? free : [lastT.find(t => t.startsWith(g + '_'))], take = all[(rand() * all.length) | 0];
    lastG.push(g); if (lastG.length > 3) lastG.shift(); lastT.push(take); if (lastT.length > 10) lastT.shift();
    return { g, take };
  }
  function fetchSpot(dark, now, wait) {
    const c = choose(biome, dark), n = next = { g: c.g, take: c.take, buf: null, at: now + wait };
    AU.kit.fetchBuf(DIR + c.take + '.ogg').then(b => { n.buf = b; }).catch(() => { n.at = 0; n.bad = true; });
  }
  function spots(s, now) {
    if (!next) { fetchSpot(s.dark, now, rnd(3, 6)); return; }
    if (next.bad) { next = null; return; }
    if (now < next.at || !next.buf) return;
    const busy = (G.aggroN || 0) > 6 || G.extractT >= 0 && G.extractT < 20; if (busy && Math.random() < .75) { next.at = now + rnd(3, 6); return; } // a loud fight: only now and then
    const S = SPOTS[biome][next.g], a = Math.random() * TAU, d = rnd(S[4], S[5]), storm = 1 - .5 * Math.max(s.rain, s.ion, s.storm);
    AU.kit.SMP['amb-one'] = [next.buf]; AU.play('ambfar', S[1] * rnd(.75, 1.1) * storm, G.cam.x + Math.cos(a) * d, G.cam.y + Math.sin(a) * d); delete AU.kit.SMP['amb-one'];
    fetchSpot(s.dark, now, Math.random() < .2 ? rnd(1.5, 3) : rnd(5, 15)); // now and then something answers
  }
  function nestSpot(now) { // wet movement at a living nest: a take from the nearest nest every few seconds while you are close
    const q = near.brood; if (!q || q[3] > 600 * 600) { nestN = null; return; }
    if (!nestN) { const gs = Object.keys(NEAR.brood), g = gs[(Math.random() * gs.length) | 0], n = nestN = { g, buf: null, at: now + rnd(1.5, 4.5) }; AU.kit.fetchBuf(DIR + g + '_' + ((Math.random() * NEAR.brood[g][0]) | 0) + '.ogg').then(b => { n.buf = b; }).catch(() => {}); return; }
    if (now < nestN.at || !nestN.buf) return;
    AU.kit.SMP['amb-one'] = [nestN.buf]; AU.play('ambnest', NEAR.brood[nestN.g][1], q[0] + rnd(-70, 70), q[1] + rnd(-70, 70)); delete AU.kit.SMP['amb-one']; nestN = null;
  }

  /* ---- sounds that go through AU.play ---- */
  const F = AU.mix.families;
  F.far = { prio: .7, cap: 5, range: 2600, near: 260, bus: 'fx' };
  AU.family({ ambfar: 'far', ambnest: 'far', thunder: 'far', quakesub: 'far', quakerock: 'far', raindrip: 'world', hiss: 'world', geyser: 'world', zap: 'world' });
  AU.range({ thunder: 6000, quakesub: 9000, hiss: 1300, geyser: 1500 }); AU.prio({ thunder: 2.2, quakesub: 2.4, geyser: 2, hiss: 2 }); AU.gap({ quakerock: .1, thunder: .5 });
  const smp = (g, ...a) => AU.kit.smp('amb-' + g, ...a);
  AU.def({ // returning nothing: without its take a sound stays silent, there is no synth version to fall back on
    ambfar(v) { smp('one', v * 1.5, rnd(.92, 1.08)); },
    ambnest(v) { smp('one', v, rnd(.85, 1.1)); },
    thunder(lag) { smp('thunder', rnd(.9, 1.2) / (1 + lag * .28), rnd(.88, 1.04) - Math.min(.15, lag * .05), lag); },
    /* the lightning of an ion storm (06-mission): the crack of the old take when it strikes close, and thunder that follows by distance */
    zap() {
      const now = AU.ctx.currentTime, lag = Math.random() < .3 ? rnd(0, .15) : rnd(.4, 2.6);
      if (now >= thunderT && AU.kit.SMP['amb-thunder']) { thunderT = now + rnd(1.8, 3.4); const a = Math.random() * TAU, d = 300 + lag * 700; AU.play('thunder', lag, G.cam.x + Math.cos(a) * d, G.cam.y + Math.sin(a) * d); if (lag > .3) return; }
      if (Math.random() < .45) return false; // the rest are far flashes without a sound of their own
    },
    quakesub() { smp('quake', 1.5, rnd(.9, 1.05)); },
    quakerock(k) { smp(k ? 'rockfall' : 'pebbles', k ? .8 : .6, rnd(.8, 1.05)); },
    raindrip() { smp('squelch', .4, rnd(1.5, 2.1)); },
    hiss() { smp('steam', .55, rnd(.95, 1.08)); },
    geyser() { smp('geyser', .85, rnd(.85, 1)); },
  });
  function hazards(now) {
    const h = G.hz; if (!h) return;
    if (h.k === 'tremor') {
      const q = h.quake > 0;
      if (q && !quakeOn) { AU.play('quakesub'); for (let i = 0; i < 5; i++) quakes.push(now + .3 + i * .55 + rnd(0, .4)); }
      quakeOn = q;
      if (quakes.length && now > quakes[0]) { quakes.shift(); const a = Math.random() * TAU, d = rnd(250, 1000); AU.play('quakerock', Math.random() < .6 ? 1 : 0, G.cam.x + Math.cos(a) * d, G.cam.y + Math.sin(a) * d); }
    } else if (h.k === 'cryo' && typeof TERR !== 'undefined') for (const q of TERR.gey) { if (q.st === 2 && q.ambS !== 2 && d2(q.x, q.y, G.cam.x, G.cam.y) < 1300 * 1300) AU.play('geyser', 0, q.x, q.y); q.ambS = q.st; }
    else if (h.k === 'acidrain' && typeof TERR !== 'undefined') { // the first heavy drops, and the dripping afterwards
      if (TERR.rainK > .02) dripT = now + 9; if (TERR.rainK < .6 && now < dripT && now > dripN) { dripN = now + rnd(.25, 1.3); const a = Math.random() * TAU, d = rnd(60, 420); AU.play('raindrip', 0, G.cam.x + Math.cos(a) * d, G.cam.y + Math.sin(a) * d); }
    }
  }
  const quakes = [];

  /* ---- every frame ---- the work happens ten times a second */
  function tick(dt, mood, now) {
    if (now < tickT) return on && failed ? false : undefined; tickT = now + .1; on = !!mood.live;
    if (!tuned) { tuned = true; AU.family({ zap: 'world' }); } // after 01e, which counts it among the blasts: lightning shouldn't duck the mix
    if (!mood.live) { // menus: the ship; a mission's own sounds go
      if (world) leave(1.5); world = null; if (!SAVE.sound) return;
      const over = G.state === 'over'; level(track('ship'), over ? 0 : BED.ship, now, 1.2); return;
    }
    if (G.world !== world || mood.biome !== biome) { leave(.6); world = G.world; biome = mood.biome; failed = false; hold(G.hz && KEEP[G.hz.k]); }
    if (!SAVE.sound || !biome || !G.player) return;
    const s = state(), want = ambWant(s);
    if (now > gustT) { gustT = now + rnd(1.2, 3.5); gustTo = rnd(.55, 1.15); } gust += (gustTo - gust) * .09; // the wind of a storm is never steady
    if (now > nearT) { nearT = now + .25; near = places(); }
    const fc = ambTone(s), slow = 1 + .1 * Math.sin(now * .11) + .07 * Math.sin(now * .27 + 2);
    for (const n in want) { const main = /-(day|night)$/.test(n), t = track(n); level(t, want[n] * (main ? slow : 1), now, main ? .9 : .5, main ? fc : s.dead ? 900 : 18000); if (t.src && main) t.src.playbackRate.setTargetAtTime(1 + .03 * Math.sin(now * .07), now, 1); }
    for (const k in near) { const q = near[k], P = PLACE[k], r = AU.kit.spatial(q[0], q[1], P[1], P[2]); if (r) level(track(k), P[0] * r.v * (s.dead ? .5 : 1) * (k === 'whirl' ? 1 : 1 - .2 * Math.min(1, s.fight)), now, .25, r.fc, r.p); }
    for (const n in T) { const t = T[n]; if (!(n in want) && !(n in near)) { if (t.v) level(t, 0, now, n in PLACE ? .5 : .8); if (now - (t.idle || (t.idle = now)) > (n in PLACE ? 25 : 12)) drop(t, .2); } }
    if (mb() > MAX) { let o = null; for (const n in T) if (!T[n].v && T[n].buf && (!o || T[n].idle < o.idle)) o = T[n]; if (o) drop(o, .2); }
    if (!(s.dead)) { spots(s, now); nestSpot(now); } hazards(now);
    if (failed) return false;
  }
  function leave(fade) { for (const n in T) drop(T[n], fade); hold(null); next = nestN = null; near = {}; quakes.length = 0; quakeOn = false; thunderT = dripT = 0; nearT = 0; }
  AU.mod.ambience = tick;
  AU.onReset(() => { quakes.length = 0; if (next) next.at = Math.max(next.at, AU.ctx.currentTime + 2); tickT = 0; }); // a new mission changes G.world, which clears the rest
  AU.mix.onStart((o, I) => { if (I.urgent && I.fam !== 'self') AU.mix.duck('amb', .6, .5, .7, .05); else if (I.fam === 'gun') AU.mix.duck('amb', .75, .25, .8, .1); }); // room for warnings and for the soldier's own gun
  return { want: ambWant, tone: ambTone, choose, mb, MAX, SPOTS, PLACE, BED, tracks: T, kept, places, get next() { return next; }, get world() { return world; }, now: () => Object.fromEntries(Object.keys(T).map(n => [n, +T[n].v.toFixed(3)])) };
})();
