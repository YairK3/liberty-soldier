/* ---------- audio: the adaptive score: plays the stems in MUSIC_SETS ----------
   Uses the extension API at the end of 01a-audio.js; the set format is in docs/audio.md, how this works in docs/audio/engine.md.
   Eight times a second `poll` looks at the game, `musicStep` turns that into calm / tense / fight / heavy, `choose` picks the set. A set is one
   "player": all stems of a section start on the same context time and loop; stem gains persist while its sections alternate. Fights come in on the
   next beat, everything else changes on a bar line. A set that isn't decoded yet leaves the running one (or the synth score in 01a) playing. */
const MUSIC_SETS = Object.create(null);
window.MUSIC_STINGS = window.MUSIC_STINGS || {}; // { win, lose, drop, objective, boss (it wakes), bossdown: { file, vol, duck } }; duck = level of the score meanwhile

const MUSIC_STATES = ['calm', 'tense', 'fight', 'heavy'];
/* how much is going on. s: n (small enemies hunting you nearby, weighted by distance), big (the same for heavies), hurt 0..1 (damage just taken),
   wave (a breach, a drop or an uplink defence), boss, sus 0..1 (the most suspicious unaware enemy), nest (distance or null), patrol, call (help is on its way) */
function musicThreat(s) {
  const hot = Math.min(s.n, 4) * .17 + Math.max(0, s.n - 4) * .07 + s.big * .5 + (s.wave ? .45 : 0) + s.hurt * .4 + (s.boss ? .8 : 0);
  const cold = Math.max(s.sus > .15 ? .2 + s.sus * .2 : 0, s.nest != null && s.nest < 750 ? .25 : 0, s.patrol ? .2 : 0, s.call ? .4 : 0);
  return Math.max(hot, cold);
}
const MUSIC_UP = [0, .16, .5, 1.6], MUSIC_DOWN = [0, .1, .28, 1], MUSIC_HOLD = [0, 6, 9, 8]; // enter at, leave below, for this many seconds
/* one step of the intensity: st = { heat, state (0..3), low, calm } is updated in place. Pure: no clock, no game state. */
function musicStep(st, s, dt) {
  const t = musicThreat(s); st.heat += (t - st.heat) * (1 - Math.exp(-dt / (t > st.heat ? .18 : .9)));
  let up = st.state; for (let i = 3; i > st.state; i--) if (st.heat >= MUSIC_UP[i]) { up = i; break; }
  if (up > st.state) { st.state = up; st.low = 0; }
  else if (st.state && st.heat < MUSIC_DOWN[st.state]) {
    if ((st.low += dt) >= MUSIC_HOLD[st.state]) { st.low = 0; while (st.state && st.heat < MUSIC_DOWN[st.state]) st.state--; }
  } else st.low = 0;
  st.calm = st.state ? 0 : st.calm + dt;
  return st;
}
const musicRest = calm => calm > 70 && (calm - 70) % 110 < 50; // after a long calm the score rests for 50 s, then returns for a minute

const MUSIC = (() => {
  const CAP = 130e6, GAIN = .85, HIT_GAP = 40, LEAD = .05;
  /* the level a set uses for a state: the first of these it has */
  const LV = { rest: ['rest', 'calm', 'tense', 'call'], calm: ['calm', 'tense', 'call'], tense: ['tense', 'calm', 'call', 'fight'], fight: ['fight', 'hold', 'heavy', 'tense'], heavy: ['heavy', 'last', 'fight', 'hold'],
    call: ['call', 'tense', 'calm', 'fight'], hold: ['hold', 'fight', 'heavy'], last: ['last', 'heavy', 'fight'] };
  const RANK = { rest: 0, calm: 0, tense: 1, call: 1, fight: 2, hold: 2, heavy: 3, last: 3 };
  const SEC = new Map(), HITS = new Map(), STB = Object.create(null), BAD = Object.create(null), SEEN = Object.create(null), SIZE = Object.create(null); // decoded sections and hits, stingers, sets that failed, section to start with next time, bytes a section of a set took
  const S = { n: 0, big: 0, hurt: 0, wave: false, boss: false, sus: 0, nest: null, patrol: false, call: false };
  const I = { heat: 0, state: 0, low: 0, calm: 0 };
  const NONE = {}, dying = [], keep = []; // nodes waiting to be freed; section keys to hold
  let ctx = null, bus, filt, air, duck, P = null, lastPoll = 0, bossT = 0, wokeT = 0, bossHp = 1, colo = false, want = '', state = 'calm', quiet = 0, lastHit = -99, duckT = 0, stings = 0, stingT = 0, offT = 0, dead = false, played = false;
  let world = null, res = null, done = 0, landed = false, hp = 100, coloDead = false, alphaDead = false, paused = false;

  function graph() {
    ctx = AU.ctx; const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 20000; filt.Q.value = .3;
    air = g(1); duck = g(1); bus = g(GAIN); air.connect(duck); duck.connect(filt); filt.connect(bus); bus.connect(AU.kit.music);
  }

  /* ---- loading ---- */
  const usable = n => !!MUSIC_SETS[n] && !BAD[n];
  const setLen = s => s.bars * s.beats * 60 / s.bpm;
  const size = n => SIZE[n] || setLen(MUSIC_SETS[n]) * MUSIC_SETS[n].stems.length * ctx.sampleRate * 8; // all stereo until one was decoded
  const bytesOf = b => b.length * b.numberOfChannels * 4;
  const keyOf = (n, i) => n + '/' + MUSIC_SETS[n].sections[i % MUSIC_SETS[n].sections.length];
  const first = n => { const i = n && SEEN[n] || 0, c = i && SEC.get(keyOf(n, i)); return c && c.bad ? 0 : i; }; // the section to begin with: not the one heard last
  function after(n, i) { // the section that follows i, past any that failed to load; i itself if there is none
    const l = MUSIC_SETS[n].sections.length; for (let j = 1; j < l; j++) { const c = SEC.get(keyOf(n, i + j)); if (!c || !c.bad) return (i + j) % l; } return i;
  }
  const get = path => Promise.resolve().then(() => AU.kit.fetchBuf(path)).catch(() => null);
  function alive() { let b = 0; for (const c of SEC.values()) b += c.bytes; return b; }
  function total() { let b = alive(); for (const k in STB) b += STB[k].bytes; return b; }
  function load(name, i) {
    const s = MUSIC_SETS[name], key = keyOf(name, i), sec = s.sections[i % s.sections.length], c = { key, name, i, bufs: null, ok: false, bad: false, use: 0, len: setLen(s), bytes: size(name) };
    SEC.set(key, c);
    if (s.hits && !HITS.has(name)) { const h = { enter: null, clear: null }; HITS.set(name, h); for (const k in s.hits) get(s.dir + s.hits[k] + '.ogg').then(b => { h[k] = b; }); }
    Promise.all(s.stems.map(t => get(s.dir + sec + '-' + t + '.ogg'))).then(l => {
      if (SEC.get(key) !== c) return; // no longer wanted
      const got = l.filter(Boolean);
      if (!got.length) { c.bad = true; c.bytes = 0; if (i % s.sections.length === 0 || s.sections.length < 2) BAD[name] = true; return; }
      // a decoder may keep a few padding samples: loop at the written length, or at the shortest stem if one is short
      const short = Math.min(...got.map(b => b.duration)); if (short < c.len - .0005) c.len = short;
      c.bufs = l; c.bytes = got.reduce((n, b) => n + bytesOf(b), 0); c.ok = true; if (got.length === l.length) SIZE[name] = c.bytes;
    });
  }
  const push = (n, i) => { if (n) { const k = keyOf(n, i); if (!keep.includes(k)) keep.push(k, n, i); } };
  function hold(hint) {
    keep.length = 0;
    const menu = want === 'menu', ni = P ? after(P.name, P.i) : 0, next = P && ni !== P.i ? P.name : null;
    if (P) push(P.name, P.i);
    const w = resolve(want); if (w && !(P && P.name === w)) push(w, first(w));
    if (menu) { if (next) push(next, ni); push(hint, first(hint)); } else { push(hint, first(hint)); if (next === w && next) push(next, ni); }
    let room = CAP; // walk down the list by priority; what no longer fits is let go
    for (let j = 0; j < keep.length; j += 3) { const c = SEC.get(keep[j]), b = c ? c.bytes : size(keep[j + 1]); if (room < b) { keep.length = j; break; } room -= b; }
    for (const [k, c] of SEC) if (!c.use && !c.bad && !keep.includes(k)) SEC.delete(k);
    for (const n of HITS.keys()) { let used = false; for (const c of SEC.values()) if (c.name === n) used = true; if (!used) HITS.delete(n); }
    for (let j = 0; j < keep.length; j += 3) if (!SEC.has(keep[j]) && alive() + size(keep[j + 1]) <= CAP) load(keep[j + 1], keep[j + 2]);
    // the stingers are short: fetched once, one at a time, and kept
    if (!stings && (P || !w)) for (const k in MUSIC_STINGS) if (!STB[k]) {
      const d = MUSIC_STINGS[k], o = STB[k] = { buf: null, bytes: 0 }; let f = d.file || k; if (!f.startsWith('sounds/')) f = 'sounds/music/' + f; if (!/\.\w+$/.test(f)) f += '.ogg';
      stings++; get(f).then(b => { stings--; if (b) { o.buf = b; o.bytes = bytesOf(b); } }); break;
    }
  }

  /* ---- playing ---- */
  function voices(p, c, T) { // every stem of a section, on one clock
    const s = MUSIC_SETS[p.name], list = [];
    s.stems.forEach((t, j) => {
      const b = c.bufs[j]; if (!b) return;
      const src = ctx.createBufferSource(), f = ctx.createGain(); src.buffer = b; src.loop = true; src.loopStart = 0; src.loopEnd = c.len;
      f.gain.setValueAtTime(0, T); f.gain.linearRampToValueAtTime(1, T + .006); src.connect(f); f.connect(p.gains[t]); src.start(T); list.push(src, f);
    });
    c.use++; p.nodes = list; p.sec = c; p.i = c.i; p.len = c.len;
  }
  function retire(p, T, fade) { // stop the running section; the short overlap hides the seam between two sections
    const l = p.nodes; for (let j = 0; j < l.length; j += 2) { if (!fade) { l[j + 1].gain.setValueAtTime(1, T); l[j + 1].gain.linearRampToValueAtTime(0, T + .025); } l[j].stop(T + (fade || .04)); }
    dying.push({ at: T + (fade || .04) + .1, nodes: l, sec: p.sec, p: fade ? p : null });
  }
  function start(name, c, T) {
    const s = MUSIC_SETS[name], p = { name, t0: T, beat: 60 / s.bpm, bar: s.beats * 60 / s.bpm, out: ctx.createGain(), gains: {}, state: null };
    p.out.connect(air);
    const lv = level(s, state); for (const t of s.stems) { const g = p.gains[t] = ctx.createGain(); g.gain.value = lv[t] || 0; g.connect(p.out); }
    p.state = state; voices(p, c, T); SEEN[name] = s.first ? 0 : (c.i + 1) % s.sections.length; return p;
  }
  function leave(T, tau) { // let the running set go
    if (!P) return; const p = P; P = null;
    retire(p, T, tau * 6); p.out.gain.setTargetAtTime(0, T, tau);
  }
  const grid = (p, t, u) => t <= p.t0 ? p.t0 : p.t0 + Math.ceil((t - p.t0) / u - 1e-6) * u;
  function level(s, st) { for (const k of LV[st]) if (s.levels[k]) return s.levels[k]; for (const k in s.levels) return s.levels[k]; return s.levels; }
  function levels(now) { // move the stems to the current state
    const from = P.state, s = MUSIC_SETS[P.name], up = RANK[state] > RANK[from], hot = up && RANK[state] >= 2, lv = level(s, state);
    const T = grid(P, now + LEAD, hot ? P.beat : P.bar), tau = hot ? .04 : up ? .35 : .7;
    for (const t of s.stems) { const g = P.gains[t].gain; g.cancelScheduledValues(now); g.setTargetAtTime(lv[t] || 0, T, tau); }
    P.state = state;
    if (hot && RANK[from] < 2) hit('enter', T); else if (RANK[from] >= 2 && RANK[state] < 2) hit('clear', T);
  }
  function shot(buf, vol, T, to) { const b = ctx.createBufferSource(), g = ctx.createGain(); b.buffer = buf; g.gain.value = vol; b.connect(g); g.connect(to); b.start(T); b.onended = () => g.disconnect(); }
  function hit(kind, T) {
    const h = HITS.get(P.name), b = h && h[kind]; if (!b || T - lastHit < HIT_GAP || T < duckT) return;
    lastHit = T; shot(b, 1, T, air);
  }
  function sting(name, now, bar, force) { // returns its length in seconds, 0 if there is none
    const o = STB[name], d = MUSIC_STINGS[name]; if (!o || !o.buf || now < stingT && !force) return 0;
    const T = bar && P ? grid(P, now + LEAD, P.beat) : now + .02, len = o.buf.duration;
    shot(o.buf, d.vol == null ? 1 : d.vol, T, filt); stingT = T + Math.min(len, 6);
    duck.gain.cancelScheduledValues(now); duck.gain.setTargetAtTime(d.duck == null ? .35 : d.duck, T, .06); duckT = T + len * .75; duck.gain.setTargetAtTime(1, duckT, .7);
    MUSIC.stings.push(name); if (MUSIC.stings.length > 20) MUSIC.stings.shift();
    return len;
  }

  const cue = (now, bar, ...names) => { for (const n of names) if (STB[n] && STB[n].buf) return sting(n, now, bar, true); return 0; }; // the first of these that exists

  /* ---- what the game is doing ---- */
  const front = () => G.faction === 'tithe' ? 'tithe' : 'swarm';
  function resolve(n) { // the set to use for a wish: itself, or the best stand-in that exists
    if (!n) return null; if (usable(n)) return n;
    const f = front(); return usable(f) ? f : usable('swarm') ? 'swarm' : usable('tithe') ? 'tithe' : null;
  }
  const near = (x, y, p, R) => (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) < R * R;
  function any(l, p, R) { if (l) for (let i = 0; i < l.length; i++) if (near(l[i].x, l[i].y, p, R)) return true; return false; }
  function look(mood) {
    const p = G.player, w = G.world; let n = 0, big = 0, patrol = false, boss = !!mood.boss; bossHp = 1; colo = false;
    for (let i = 0; i < G.aliens.length; i++) {
      const a = G.aliens[i]; if (a.colo || a.hp <= 0 || a.tut) continue;
      const d = (a.x - p.x) * (a.x - p.x) + (a.y - p.y) * (a.y - p.y); if (d > 1500 * 1500) continue;
      if (!a.aggro) { if (a.patrol && d < 800 * 800) patrol = true; continue; }
      const k = d < 900 * 900 ? 1 : .35;
      if (a.d.hvy || a.big || a.alpha || a.type === 'brute' || a.type === 'charger' || a.type === 'spewer' || a.type === 'titan') { big += k; if (a.alpha || a.type === 'titan' || a.big) bossHp = Math.min(bossHp, a.hp / a.max); } else n += k;
    }
    let up = false; const C = G.colossi; if (C) for (let i = 0; i < C.length; i++) if (C[i].awake && !C[i].dead) { boss = colo = true; bossHp = Math.min(bossHp, C[i].hp / C[i].max); }
    if (w && w.terminals) for (const t of w.terminals) if (t.active && !t.done && near(t.x, t.y, p, 700)) up = true;
    S.n = n; S.big = big; S.boss = boss; S.patrol = patrol; S.sus = mood.tension || 0; S.nest = mood.nest == null ? null : mood.nest; S.call = !!(G.calls && G.calls.caller && G.calls.caller.hp > 0);
    S.wave = up || any(G.breachEv, p, 1600) || any(G.machDrops, p, 1600) || any(G.codaRifts, p, 1600);
  }
  function events(now) { // moments that get a stinger
    const p = G.player, w = G.world, d = doneCount() + w.nests.length - nestsLeft();
    const cd = !!(w.colo && w.colo.dead), ad = !!w.alphaDead, dn = p.dropT <= 0;
    if (world !== w) { world = w; landed = dn; done = d; coloDead = cd; alphaDead = ad; res = null; I.heat = I.state = I.low = I.calm = 0; S.hurt = 0; bossT = wokeT = quiet = 0; hp = p.hp; for (const k in BAD) delete BAD[k]; for (const [k, c] of SEC) if (c.bad) SEC.delete(k); } // a download that failed gets another chance
    if (G.result && res !== G.result) { res = G.result; quiet = now + Math.max(2, sting(res, now, false, true) * .85); leave(now + LEAD, .3); return; }
    if (G.range || G.tut) { landed = dn; return; }
    if (!landed && dn) { landed = true; sting('drop', now); }
    if (cd && !coloDead || ad && !alphaDead) { bossT = 0; cue(now, false, 'bossdown', 'objective'); } else if (d > done) sting('objective', now, true);
    done = d; coloDead = cd; alphaDead = ad;
  }
  function choose(now, dt, mood) { // sets want and state, returns the set worth preparing
    if (G.state !== 'play') { want = 'menu'; state = 'calm'; res = G.state === 'over' ? res : null; S.hurt = 0; if (G.state === 'menu') { quiet = 0; world = null; } return front(); }
    if (G.result) { want = 'menu'; return null; }
    const p = G.player; look(mood); musicStep(I, S, dt);
    if (S.boss) { if (now >= bossT && now >= wokeT && !G.range) { cue(now, true, 'bosswake', 'boss'); wokeT = now + 90; } bossT = now + 7; }
    const s = G.shuttle, ex = !G.range && (G.extractT >= 0 || s && s.state !== 'leave');
    if (ex) { want = 'extract'; const t = G.extractT; state = t < 0 || t <= 15 ? 'last' : t > (G.extractMax || 60) - 12 ? 'call' : 'hold'; return null; }
    if (now < bossT) { want = 'boss-' + front(); state = bossHp < .5 || !colo && I.state > 2 ? 'heavy' : 'fight'; return null; }
    want = front(); state = I.state || !musicRest(I.calm) ? MUSIC_STATES[I.state] : 'rest';
    const c = G.world.colo, b = c && !c.dead && near(c.x, c.y, p, 1900) || G.alpha && G.alpha.hp > 0 && near(G.alpha.x, G.alpha.y, p, 1700);
    return b ? 'boss-' + front() : G.phase === 'exfil' && !G.arcade ? 'extract' : null;
  }
  function free(now) {
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; if (now < d.at) continue; for (const n of d.nodes) n.disconnect(); if (d.p) d.p.out.disconnect(); d.sec.use--; dying.splice(i, 1); }
  }

  function update(dt, m, now) {
    if (dead) return false;
    if (!ctx) { if (!AU.ctx || !AU.kit.music) return false; graph(); }
    free(now);
    if (m.paused !== paused) { // a pause screen keeps the score, far away behind a wall
      paused = !!m.paused; filt.frequency.cancelScheduledValues(now); filt.frequency.setTargetAtTime(paused ? 420 : 20000, now, paused ? .12 : .2); bus.gain.setTargetAtTime(GAIN * (paused ? .5 : 1), now, .15);
    }
    const off = !SAVE.sound || !(SAVE.musVol == null || +SAVE.musVol > 0) || SAVE.vol === 0;
    if (off) { // muted: after a while let the memory go too
      if (!offT) offT = now; if (now - offT > 8) { leave(now + .01, .05); SEC.clear(); HITS.clear(); return true; }
    } else offT = 0;
    if (!paused) {
      const p = G.player; if (G.state === 'play' && p) { if (p.hp < hp - .5) S.hurt = Math.min(1, S.hurt + (hp - p.hp) / 40); hp = p.hp; }
      if (now - lastPoll >= .12 || now < lastPoll) {
        const st = Math.min(.5, Math.max(0, now - lastPoll)); lastPoll = now;
        S.hurt = Math.max(0, S.hurt - st * .35);
        if (G.state === 'play' && G.world) events(now);
        const h = choose(now, st, m.mood || NONE); if (!off) hold(h && usable(h) ? h : null);
        air.gain.setTargetAtTime(state === 'rest' ? .3 : 1, now, state === 'rest' ? 3 : state === 'calm' ? 2 : .1);
      }
    }
    const w = resolve(want), nx = w && !paused && !off && now >= quiet && (!P || P.name !== w) && SEC.get(keyOf(w, first(w))), go = nx && nx.ok;
    if (P) {
      while (now >= P.t0 + P.len) P.t0 += P.len;
      if (!paused && P.state !== state && !go) levels(now); // also while another set is still being decoded
      if (P.name === w || paused) {
        const end = P.t0 + P.len, left = end - now;
        if (left < .4 && left > .03 && now > P.t0) { // the next section takes over exactly at the loop end
          const n = MUSIC_SETS[P.name].sections.length, ni = after(P.name, P.i), c = ni !== P.i && SEC.get(keyOf(P.name, ni));
          if (c && c.ok) { retire(P, end, 0); voices(P, c, end); P.t0 = end; SEEN[P.name] = (c.i + 1) % n; }
        }
      }
    }
    if (go) {
      const T = P ? grid(P, now + LEAD, P.bar) : now + LEAD, was = P ? RANK[P.state] : 0; if (P) leave(T, P.bar / 5);
      P = start(w, nx, T); played = true; if (RANK[state] >= 2 && was < 2) hit('enter', T);
    }
    return !!(P || dying.length || played && w);
  }
  if (typeof AU !== 'undefined') AU.mod.music = (dt, m, now) => { try { return update(dt, m, now); } catch (e) { // never leave the game without a score: hand over to the synth for good
    dead = true; P = null; if (bus) bus.disconnect(); if (window.__auDebug) console.warn('music:', e); return false; } };

  return { stings: [], sample: S, intensity: I, get want() { return want; }, get set() { return P && P.name; }, get state() { return P ? P.state : state; }, get section() { return P && MUSIC_SETS[P.name].sections[P.i % MUSIC_SETS[P.name].sections.length]; },
    get bytes() { return total(); }, get loaded() { return [...SEC.values()].filter(c => c.ok).map(c => c.key); }, get failed() { return dead; }, get start() { return P && P.t0; },
    get levels() { const o = {}; if (P) for (const k in P.gains) o[k] = +P.gains[k].gain.value.toFixed(3); return o; }, choose: resolve };
})();
AU.music = MUSIC;
