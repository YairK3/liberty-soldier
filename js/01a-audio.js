/* ---------- audio (Web Audio and bundled CC0 effects) ----------
   Mix (docs/audio/mix.md): each sound = a voice: gain -> (air lowpass when far) -> pan -> one of four buses, plus a send into the reverb of the place.
     fx  (most sounds)      -> compressor -> duck --\
     own (your guns, gear)  -> duck -----------------+-> sfx (effects slider) -> muffle lowpass -\
     big (blasts)           -> compressor -----------/   amb, music -> their sliders and ducks --+-> limiter -> soft clip -> master (volume)
     warn (warnings)        -> compressor -> alerts (effects slider, skips the muffle) ---------/
   Which sound goes where, how far it carries and how many may sound at once is decided by the tables in 01e-mix.js.
   AU.play(name, arg, x, y): a one-shot; x, y (world units) make it quieter with distance and panned.
   AU.loop(name, vol, x, y): a continuous sound (flamethrower, fire, laser, gas, shield hum); call it every
   frame while it should be heard, the loudest call of the frame wins, and it fades out once nobody calls it.
   Volumes: SAVE.vol (master), SAVE.sfxVol, SAVE.musVol (0..1), SAVE.sound = mute switch (M). */
const AU = (() => {
  let ctx = null, master = null, noise = null, sfx = null, musBus = null, revIn = null, lp = null, muffleUntil = 0, mus = null, curve = null, crackleBuf = null, ambBed = null, nextClick = 0, nextThrob = 0;
  let OUT = null; // where the current one-shot's layers go (its positional gain)
  let alerts, shots, warnings, wet, amb, paused = false, scoreOn = false;
  let IN = null, GATE = null, DUCK = null, revOut = null, limiter = null; // bus inputs, their per-mission gates, duck gains, the reverb's return, the limiter
  const X = Object.create(null), HOOKS = [], RESETS = [], MOD = { music: null, ambience: null }; // extension points for the 01c-01f files, see the API at the end
  const priority = new Set(['chargewarn', 'hurt', 'injury', 'pdeath', 'siren', 'alarm', 'shieldbreak', 'minetrip',
    'bugcall', 'machinecall', 'codacall', 'dropalarm', 'lockon', 'screech', 'growl', 'roar', 'orbcharge', 'chargetick',
    'meteorfall', 'landwarn', 'lowmag', 'fracture', 'heavyservo', 'heavygrowl']);
  // One-shot gates prevent delayed blasts, tails and reload clacks from
  // following the player into another deployment. Loop graphs stay shared.
  function resetField() {
    if (!ctx) return;
    if (GATE) { for (const b in GATE) GATE[b].disconnect(); wet.disconnect(); }
    GATE = {}; for (const b in IN) { GATE[b] = ctx.createGain(); GATE[b].connect(IN[b]); POOL[b] = [[], []]; }
    shots = GATE.fx; warnings = GATE.warn; VO.length = 0;
    wet = ctx.createGain(); wet.connect(revIn);
    const now = ctx.currentTime;
    for (const k in PLACE) if (PLACE[k].wetT > now - 3) convolver(PLACE[k]); // a ringing convolver would carry the old field's tail over
    for (const k in LOOPS) {
      const L = LOOPS[k];
      L.on = false; L.v = 0; L.out.gain.cancelScheduledValues(now);
      L.out.gain.setTargetAtTime(0, now, .01);
    }
    for (const key in last) delete last[key];
    for (const b in DUCK) { DUCK[b].cancelScheduledValues(now); DUCK[b].setTargetAtTime(1, now, .02); DK[b].until = 0; }
    if (mus) mus.ten = mus.boss = mus.fin = mus.rhythm = mus.ext = 0;
    lp.frequency.cancelScheduledValues(now); lp.frequency.setTargetAtTime(20000, now, .05);
    muffleUntil = muffleT = nextThrob = nextClick = 0;
    for (const f of RESETS) guard(f);
  }
  function guard(f, ...a) { try { return f(...a); } catch (e) { if (window.__auDebug) console.warn('audio:', e); } }
  const last = Object.create(null);
  /* ---- voices ---- every AU.play is one voice: { name, fam, prio, v, t0, end, ch (its gain, pan...), srcs }. Layers report their end through track(), so
     delayed parts count too. Finished voices give their nodes back to POOL. */
  const VO = [], POOL = Object.create(null), TAB = { prio: {}, fam: {}, range: {}, near: {}, bus: {}, gain: {}, big: {} }, FAMS = Object.create(null), INFO = Object.create(null);
  const MIX = { max: 34, classify: null, occlude: null, starts: [], stats: { started: 0, merged: 0, dropped: 0, stolen: 0, peak: 0 } };
  let CUR = null, LAG = 0, muffleT = 0;
  function track(s, t0, dur) { if (CUR) { CUR.srcs.push(s); if (t0 + dur > CUR.end) CUR.end = t0 + dur; } }
  /* what the tables say about a sound; names nobody listed are sorted by MIX.classify (01e) */
  function info(name) {
    let I = INFO[name]; if (I) return I;
    const fam = TAB.fam[name] || (MIX.classify && MIX.classify(name)) || 'misc', F = FAMS[fam] || {}, urgent = priority.has(name), pick = (t, d) => t[name] != null ? t[name] : d;
    const prio = pick(TAB.prio, urgent ? 3 : F.prio == null ? 1.5 : F.prio);
    I = INFO[name] = { fam, prio, urgent, cap: F.cap || 4, far: pick(TAB.range, F.range || 1700), near: pick(TAB.near, F.near || 260), bus: pick(TAB.bus, urgent ? 'warn' : F.bus || 'fx'), gain: pick(TAB.gain, 1) * (F.gain || 1), big: !!pick(TAB.big, F.big) };
    return I;
  }
  const retable = (t, o) => { Object.assign(TAB[t], o); for (const n in o) delete INFO[n]; };
  function chain(bus, far) { // a voice's own nodes, reused when possible
    const pool = POOL[bus][far ? 1 : 0]; if (pool.length) return pool.pop();
    const g = ctx.createGain(), pan = ctx.createStereoPanner(), send = ctx.createGain(); let air = null;
    if (far) { air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.Q.value = .4; g.connect(air); air.connect(pan); air.connect(send); } else { g.connect(pan); g.connect(send); }
    pan.connect(GATE[bus]); send.connect(wet);
    return { g, pan, send, air, pool };
  }
  function drop(i) { const o = VO[i]; VO[i] = VO[VO.length - 1]; VO.length--; return o; }
  function finish(i) { const o = drop(i); if (!o.own && o.ch.pool.length < 16) o.ch.pool.push(o.ch); }
  function steal(o, now) { // fade out and stop: its place is needed
    const i = VO.indexOf(o); if (i < 0) return; drop(i); MIX.stats.stolen++;
    const g = o.ch.g.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0, now, .012);
    for (const s of o.srcs) try { s.stop(now + .07); } catch (e) {}
  }
  const worth = (o, now) => o.prio + .8 * o.v - .9 * clamp((now - o.t0) / Math.max(.05, o.end - o.t0), 0, 1); // tails are worth less than fresh sounds
  /* ---- places (reverb) ---- PLACE[k] = { g (its input), conv, buf, wetT (when it was last fed) } */
  const PLACE = Object.create(null); let place = 'open';
  function convolver(P) {
    if (P.conv) { P.g.disconnect(); P.conv.disconnect(); }
    P.conv = ctx.createConvolver(); P.conv.buffer = P.buf; P.g.connect(P.conv); P.conv.connect(revOut); P.wetT = 0;
  }
  function setPlace(k, sec) {
    if (!ctx || !PLACE[k] || k === place) return; place = k;
    for (const n in PLACE) PLACE[n].g.gain.setTargetAtTime(n === k ? 1 : 0, ctx.currentTime, (sec || 1) / 3);
  }
  /* ---- ducking ---- duck('music' | 'amb' | 'fx' | 'own', to, hold, release, attack): turn a bus down to `to` for `hold` s; the deepest running duck wins */
  const DK = { fx: { to: 1, until: 0 }, own: { to: 1, until: 0 }, amb: { to: 1, until: 0 }, music: { to: 1, until: 0 } };
  function duck(b, to, hold, rel, att) {
    if (!ctx) return; const now = ctx.currentTime, D = DK[b], cur = now < D.until ? D.to : 1;
    if (to > cur || (to === cur && now + hold <= D.until)) return;
    DUCK[b].cancelScheduledValues(now); DUCK[b].setTargetAtTime(to, now, att || .012); DUCK[b].setTargetAtTime(1, now + hold, rel || .2);
    D.to = to; D.until = now + hold;
  }
  const aim = (p, v, t, k) => { if (p.__v === v) return; p.__v = v; p.setTargetAtTime(v, t, k); }; // sliders: only a changed value makes an event
  const GAP = { heavyservo: 2, heavygrowl: 2, landwarn: 1.2, lowmag: 1, metalhit: .07, stonehit: .12, stagger: .24,
    bigboom: .13, lockon: .16, shieldbreak: .3, fracture: .32, roar: .24, alarm: .75, chitter: .24, bolt: .085,
    flameon: 0.3, cannon: 0.05, shieldhit: 0.08, minetrip: 0.05, dog: 0.07, sentry: 0.06, hit: 0.03, die: 0.04, boom: 0.04, killtick: 0.04, crit: 0.05, growl: 0.12, screech: 0.15, rumble: 0.5, step: 0.12 };
  /* gain staging: a heavy fight lands near -17 LUFS, a quiet walk 10-14 LU below; a -16 LUFS music set comes out near -25 */
  const LEVEL = { fx: 1, own: 1.9, big: .72, warn: 1.2, amb: 1.2, music: 1.6, verb: .55, pre: .27, post: 1 };
  function init() {
    if (ctx) { if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume(); return; } // 'interrupted' is Safari after a call or lock screen
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const G1 = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
      const squash = (th, knee, ratio, att, rel) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = knee; c.ratio.value = ratio; c.attack.value = att; c.release.value = rel; return c; };
      master = G1(0); master.connect(ctx.destination);
      // the end of the line: a limiter, then a curve that is straight up to 0.7 and can never pass 0.87 (-1.2 dB)
      const clip = ctx.createWaveShaper(), cc = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); cc[i] = Math.sign(x) * (a < .7 ? a : .7 + .17 * Math.tanh((a - .7) / .17)); }
      clip.curve = cc; clip.connect(master);
      const post = G1(LEVEL.post); post.connect(clip); limiter = squash(-7, 3, 20, .001, .12); limiter.connect(post);
      const pre = G1(LEVEL.pre); pre.connect(limiter);
      lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.connect(pre);
      sfx = ctx.createGain(); sfx.connect(lp);
      IN = { fx: G1(LEVEL.fx), own: G1(LEVEL.own), big: G1(LEVEL.big), warn: G1(LEVEL.warn) };
      const fxDuck = G1(1), ownDuck = G1(1), ambDuck = G1(LEVEL.amb), musDuck = G1(LEVEL.music);
      const fxC = squash(-20, 14, 3, .006, .16); IN.fx.connect(fxC); fxC.connect(fxDuck); fxDuck.connect(sfx);
      IN.own.connect(ownDuck); ownDuck.connect(sfx); const bigC = squash(-14, 10, 3, .012, .25); IN.big.connect(bigC); bigC.connect(sfx);
      alerts = ctx.createGain(); alerts.connect(pre); const wC = squash(-16, 8, 4, .004, .18); IN.warn.connect(wC); wC.connect(alerts);
      amb = ctx.createGain(); const ambDk = G1(1); amb.connect(ambDk); ambDk.connect(ambDuck); ambDuck.connect(lp); // ambience beds: follows the effects slider
      musBus = ctx.createGain(); const musDk = G1(1); musBus.connect(musDk); musDk.connect(musDuck); musDuck.connect(lp);
      DUCK = { fx: fxDuck.gain, own: ownDuck.gain, amb: ambDk.gain, music: musDk.gain };
      const len = ctx.sampleRate;
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // reverb: the impulse response of the place you stand in (sounds/ir_*.ogg, tools/sound/ir.py); plain decaying noise until they are decoded
      const rl = (ctx.sampleRate * 1.6) | 0, ir = ctx.createBuffer(2, rl, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); let y = 0; for (let i = 0; i < rl; i++) { y += ((Math.random() * 2 - 1) - y) * .35; ch[i] = y * Math.pow(1 - i / rl, 3.6) * (i < 900 ? i / 900 : 1); } }
      revOut = ctx.createBiquadFilter(); revOut.type = 'lowpass'; revOut.frequency.value = 5000; revOut.Q.value = .5; revOut.connect(sfx);
      revIn = G1(LEVEL.verb); place = 'open';
      for (const k of ['open', 'canyon', 'base']) { const P = PLACE[k] = { g: G1(k === place ? 1 : 0), buf: ir, conv: null, wetT: 0 }; revIn.connect(P.g); convolver(P); fetchBuf('sounds/ir_' + k + '.ogg').then(b => { P.buf = b; convolver(P); }).catch(e => { if (window.__auDebug) console.warn('reverb ' + k + ':', e && e.message); }); }
      // soft clip curve for gun crunch
      curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 4) / Math.tanh(4); }
      // fire crackle: sparse random pops, looped
      const cl = ctx.sampleRate * 2; crackleBuf = ctx.createBuffer(1, cl, ctx.sampleRate); const cd = crackleBuf.getChannelData(0);
      for (let n = 0; n < 70; n++) { const at = (Math.random() * (cl - 900)) | 0, a = Math.random() * 0.9 + 0.1, L = 40 + ((Math.random() * 500) | 0); for (let i = 0; i < L; i++) cd[at + i] += (Math.random() * 2 - 1) * a * Math.pow(1 - i / L, 2); }
      resetField(); applyVol(true);
      loadSamples();
    } catch (e) { ctx = null; }
  }
  function applyVol(now) {
    if (!ctx) return;
    const t = ctx.currentTime, k = now ? 0.001 : 0.05;
    const v = (x, def) => clamp(x == null ? def : +x, 0, 1);
    aim(master.gain, SAVE.sound ? v(SAVE.vol, 1) : 0, t, k);
    const level = paused ? 0 : v(SAVE.sfxVol, 1), kk = paused ? .025 : k;
    aim(alerts.gain, level, t, kk); aim(sfx.gain, level, t, kk); aim(amb.gain, level, t, kk);
    // The supplied score already responds to combat and extraction.
    // Give final-life warnings extra headroom without changing the score.
    const lastLife = G.state === 'play' && (G.departed || G.lives === 0);
    aim(musBus.gain, v(SAVE.musVol, .8) * (paused && !scoreOn ? 0 : lastLife ? .58 : 1), t, paused ? .025 : .22);
  }
  const dest = out => out || OUT || sfx;
  function tone(f, dur, type, vol, slide, delay, out, att) {
    const t0 = ctx.currentTime + LAG + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t0 + dur);
    if (att) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + att); } else g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest(out));
    o.start(t0); o.stop(t0 + dur + 0.02); track(o, t0, dur);
    return o;
  }
  function hiss(dur, vol, freq, q, slide, delay, type, out, att) {
    const t0 = ctx.currentTime + LAG + (delay || 0);
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq, t0); f.Q.value = q || 1;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t0 + dur);
    const g = ctx.createGain();
    if (att) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + att); } else g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest(out));
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02); track(s, t0, dur);
  }
  /* a soft-clipper in front of the current output: gives shots and blasts grit */
  function grit(drive) { const w = ctx.createWaveShaper(); w.curve = curve; const g = ctx.createGain(); g.gain.value = drive || 1; g.connect(w); w.connect(dest()); return g; }
  const jit = () => rand(0.94, 1.06);
  /* building blocks */
  const crack = (dur, vol, f, d, delay) => hiss(dur, vol, f, 1.1, 0.8, delay, 'bandpass', grit(d || 2));
  const body = (dur, vol, f, slide, delay) => hiss(dur, vol, f, 0.9, slide || 0.3, delay);
  const thump = (f, dur, vol, delay) => tone(f, dur, 'sine', vol, 0.42, delay);
  const click = (f, vol, delay) => { tone(f, 0.018, 'square', vol, 0.6, delay); hiss(0.025, vol * 1.4, f * 1.6, 3, 1, delay, 'bandpass'); };
  const clank = (f, vol, delay) => { tone(f, 0.12, 'triangle', vol, 0.97, delay); tone(f * 2.76, 0.07, 'triangle', vol * 0.5, 1, delay); hiss(0.04, vol, f * 2, 4, 1, delay, 'bandpass'); };
  const pops = (n, span, f, vol, delay) => { for (let i = 0; i < n; i++) { const t = (delay || 0) + Math.random() * span; hiss(0.05, vol * rand(0.5, 1), f * rand(0.7, 1.3), 1.4, 0.4, t, 'bandpass', grit(2)); tone(rand(70, 110), 0.07, 'sine', vol * 0.6, 0.5, t); } };
  /* a ballistic gunshot: snap, crack, blast body, low punch and an outdoor tail (v volume, cf crack Hz, bf body Hz, lf punch Hz, len, tail s, drive) */
  function gun(v, cf, bf, lf, len, tail, drive) {
    const k = jit();
    hiss(0.006, v * 1.2, 6000, 0.7, 1, 0, 'highpass', grit(drive * 2));
    hiss(0.045 * len, v, cf * k, 0.9, 0.6, 0, 'bandpass', grit(drive));
    hiss(0.14 * len, v * 0.85, bf * k, 0.8, 0.25, 0.002, 'lowpass', grit(drive * 0.8));
    tone(lf * k, 0.12 * len, 'sine', v * 1.1, 0.4); tone(lf * 2 * k, 0.05 * len, 'triangle', v * 0.4, 0.5);
    hiss(tail, v * 0.12, 1400, 0.7, 0.4, 0.03, 'lowpass');
  }
  /* falling pitch with a doppler-ish wobble (shells, bombs) */
  function whistleTone(f0, f1, dur, vol, delay) { const o = tone(f0, dur, 'sine', vol, f1 / f0, delay, null, 0.08); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 7; lg.gain.value = f0 * 0.012; l.connect(lg); lg.connect(o.frequency); const t0 = ctx.currentTime + LAG + (delay || 0); l.start(t0); l.stop(t0 + dur + 0.02); }

  /* ---- Kenney samples (CC0, sounds/; see sounds/LICENSE-kenney.txt) ----
     Groups of variants; each loads in the background after the first click. A sound whose samples are not
     decoded yet (or a browser that can't decode Ogg) uses its synth version from S instead. */
  const BANK = {
    lzL: ['laserLarge_000', 'laserLarge_001', 'laserLarge_002'],
    crunch: ['explosionCrunch_000', 'explosionCrunch_001', 'explosionCrunch_002', 'explosionCrunch_003'],
    crunchBig: ['explosionCrunch_004'], lowBoom: ['lowFrequency_explosion_000'], lowThud: ['lowFrequency_explosion_001'],
    field: ['forceField_000', 'forceField_002'], thrust: ['thrusterFire_001'], jetEng: ['spaceEngineLarge_000'], heronEng: ['spaceEngineLow_000'],
    hum: ['engineCircular_000'], slime: ['slime_000'], ooze: ['slime_001'], doorClose: ['doorClose_001'],
    comp: ['computerNoise_000'], clang: ['impactMetal_001'],
    wet: ['impactSoft_medium_000', 'impactSoft_medium_001', 'impactSoft_medium_002'], splat: ['impactSoft_heavy_000', 'impactSoft_heavy_001'],
    punchH: ['impactPunch_heavy_000', 'impactPunch_heavy_001'], punchM: ['impactPunch_medium_000', 'impactPunch_medium_001'],
    metL: ['hitMetal_light_000', 'hitMetal_light_001', 'hitMetal_light_002'], metM: ['hitMetal_medium_000', 'hitMetal_medium_001'], metH: ['hitMetal_heavy_000', 'hitMetal_heavy_001'],
    plate: ['impactPlate_heavy_000', 'impactPlate_heavy_001'], tin: ['impactTin_medium_000', 'impactTin_medium_001'], glass: ['impactGlass_heavy_000', 'impactGlass_heavy_002'],
    tap: ['impactGeneric_light_000', 'impactGeneric_light_001'],
    /* field recordings picked by Yair from audition clips (Dec 2026): The Free Firearm Sound Library and layered CC0 blasts, cut by tools/sound/export.py; see assets/credits/sounds.md */
    gunRifle: ['gunRifle_0', 'gunRifle_1', 'gunRifle_2', 'gunRifle_3'], gunSmg: ['gunSmg_0', 'gunSmg_1', 'gunSmg_2'], gunShotgun: ['gunShotgun_0', 'gunShotgun_1'], gunDmr: ['gunDmr_0', 'gunDmr_1'],
    gunPistol: ['gunPistol_0', 'gunPistol_1'], gunRevolver: ['gunRevolver_0', 'gunRevolver_1'], gunMpistol: ['gunMpistol_0', 'gunMpistol_1'], blastA: ['blastA_0'], blastHeavy: ['blastHeavy_0'],
    roarB: ['roar_0', 'roar_1', 'roar_2'], squelch: ['squelch_0', 'squelch_1', 'squelch_2', 'squelch_3', 'squelch_4', 'squelch_5'], smack: ['smack_0', 'smack_1', 'smack_2', 'smack_3', 'smack_4'],
    bugvoice: ['bugvoice_0', 'bugvoice_1', 'bugvoice_2', 'bugvoice_3', 'bugvoice_4', 'bugvoice_5', 'bugvoice_6', 'bugvoice_7'],
    reloadRifle: ['reloadRifle_0'], reloadPistol: ['reloadPistol_0'], shell: ['shell_0', 'shell_1'], rack: ['rack_0'],
  };
  /* ElevenLabs sound effects (Dec 2026): every sound without a field recording, generated by tools/sound/elevenlabs.mjs from the prompts in
     tools/sound/elevenlabs.json and cut by el_export.py into sounds/el_<name>.ogg (levels matched by loudness). EL[name] = [volume, pitch jitter,
     f(arg) → { v: volume ×, r: rate × }]. play() tries these first; a sound whose file isn't decoded yet falls back to K, then the synth in S. */
  const EL = {
    rocket: [.75, .04], rail: [.8, .03], railcharge: [.45, 0], flameon: [.5, .05], flameoff: [.4, .05], arc: [.55, .08], chargefire: [.8, .03], chargeready: [.3, 0], chargewarn: [.35, 0],
    tube: [.85, .03], tubedrop: [.45, .08], acannon: [.8, .04], acclip: [.45, 0], acbolt: [.45, 0], sinkout: [.45, 0], sinkin: [.4, 0], vent: [.45, 0], gl: [.6, .05],
    equip: [.3, .05], empty: [.4, .04], throw: [.35, .08], nade: [.35, .05], smoke: [.45, .05], swing: [.35, .1], slash: [.45, .1], punch: [.6, .1],
    metalhit: [.25, .1], stonehit: [.22, .12], fracture: [.5, .06], stagger: [.4, .08], lowmag: [.35, 0], landwarn: [.4, 0], heavyservo: [.45, .05], heavygrowl: [.55, .06],
    bugcall: [.5, .08], machinecall: [.45, .04], codacall: [.4, .05], die: [.45, .12], step: [.18, .12], cough: [.35, .06], growl: [.45, .1], rumble: [.6, .05],
    screech: [.4, .1], acid: [.35, .12], hurt: [.5, .08], stim: [.45, 0], heart: [.5, 0], injury: [.55, .05],
    bolt: [.4, .1], hbolt: [.55, .06], spinup: [.35, .04], servo: [.22, .15], mstep: [.25, .12], mdie: [.55, .1], dropalarm: [.45, 0], dropship: [.6, .03], rlaunch: [.5, .06],
    lockon: [.25, 0], fabpress: [.4, .06], chime: [.25, .15], orbcharge: [.35, .03], orb: [.4, .08], blink: [.4, .1], cshield: [.3, .12], cpop: [.45, .1], cshup: [.3, .04],
    cdie: [.45, .1], riftopen: [.55, .03], cstep: [.35, .1], pdeath: [.65, 0],
    beep: [.3, 0], err: [.4, 0], lock: [.4, 0], ready: [.35, 0], pickup: [.35, 0], done: [.45, 0], alarm: [.45, 0], tick: [.2, 0], killtick: [.22, 0], crit: [.35, .04],
    sting: [.5, 0], victory: [.6, 0], lose: [.55, 0], upload: [.18, .05], zap: [.4, .1],
    beacon: [.25, 0], beaconland: [.4, .05], whistle: [.45, .04], pod: [.45, .05], podfall: [.45, .04], podland: [.7, .05], podopen: [.45, .05], jet: [.75, .05],
    strafe: [.75, .04], precision: [.85, .04], cluster: [.7, .05], napalm: [.8, .04], heavy: [.9, .03], barrage: [.7, 0], laserup: [.6, .03], gas: [.5, .05],
    flare: [.4, .05], gust: [.45, .08], stun: [.6, .04], deploy: [.45, .03], sentry: [.4, .06], mortar: [.6, .06], kestrel: [.75, .04], locktone: [.25, 0], locked: [.3, 0],
    arczap: [.5, .1], lance: [.9, .03], creep: [.7, 0], veil: [.5, .05], pavise: [.4, .1], pavbreak: [.6, .05], dog: [.3, .08], mines: [.5, .05], minearm: [.25, 0],
    minetrip: [.45, 0], shieldup: [.5, 0], shielddown: [.45, 0], shieldhit: [.3, .1], shieldbreak: [.6, .04], jump: [.6, .06], jumpland: [.5, .08], supply: [.45, .04],
    nuke: [1, 0], meteorfall: [.55, .05], meteorhit: [.9, .05], siren: [.5, 0], doors: [.55, 0], rescue: [.35, 0], yelp: [.35, .12], armed: [.5, 0], chargetick: [.4, 0],
    hmg: [.65, .05], atgun: [.85, .04], empmount: [.4, .04], overheat: [.45, 0], wallup: [.5, .04], wallhit: [.45, .1], pingmark: [.3, 0], pingtag: [.3, 0],
    mechstep: [.6, .08], mechgun: [.7, .05], mechboot: [.5, 0], roverstart: [.55, 0], rovergun: [.5, .06], roverhot: [.45, 0], crash: [.7, .06], ram: [.6, .08], skid: [.3, .1], heron: [.6, 0],
  };
  const ELF = { // what a sound's argument changes
    beep: n => ({ r: 1 + (n || 0) * 0.15 }), killtick: n => ({ r: Math.pow(2, (Math.min(n || 1, 10) - 1) / 12 * 2) }), locktone: k => ({ r: 0.8 + (k || 0) * 0.8 }),
    orbcharge: n => ({ r: n === 2 ? 0.55 : n === 1 ? 1.5 : 1 }), chargetick: h => ({ r: h ? 1.4 : 1 }), pingmark: o => ({ r: o ? 0.85 : 1 }), empmount: n => ({ r: n ? 1.15 : 1 }),
    chime: n => ({ v: Math.min(1.6, 0.8 + (n || 1) * 0.1) }), servo: n => ({ v: Math.min(1.6, 0.8 + (n || 1) * 0.1) }), mstep: n => ({ v: n || 1 }), cstep: n => ({ v: n || 1 }), step: n => ({ v: n || 1 }),
    mdie: b => ({ r: b ? 0.75 : 1, v: b ? 1.4 : 1 }), cpop: b => ({ r: b ? 0.8 : 1, v: b ? 1.3 : 1 }), cdie: b => ({ r: b ? 0.75 : 1, v: b ? 1.3 : 1 }), ram: b => ({ r: b ? 0.8 : 1.1, v: b ? 1.3 : 1 }),
    heavy: () => ({ r: 1.7 }), // the bomb's scream, sped up to end as it lands (the blast is bigboom)
    crash: k => ({ v: clamp(k || 0.5, 0.2, 1) * 1.4 }), gust: a => ({ v: clamp(a || 0.5, 0.05, 1) * 1.4 }),
  };
  const ELARG = new Set(['flare']); // these use the recording only without an argument (flare(1) = the pop in the sky stays synth)
  const ELALIAS = { rsentry: 'rocket' }; // the rocket sentry fires the launcher's rocket
  function elPlay(name, arg) {
    if (ELALIAS[name]) name = ELALIAS[name];
    const e = EL[name], g = 'el_' + name; if (!e || !has(g) || (ELARG.has(name) && arg)) return false;
    const m = ELF[name] ? ELF[name](arg) : null, r = (m && m.r || 1) * (e[1] ? rand(1 - e[1], 1 + e[1]) : 1);
    if (name === 'jet') { const t0 = ctx.currentTime, d = arg || 1, pn = ctx.createStereoPanner(); pn.connect(dest()); pn.pan.setValueAtTime(-0.9 * d, t0); pn.pan.linearRampToValueAtTime(0.9 * d, t0 + SMP[g][0].duration / r); return smp(g, e[0], r, 0, 0, 0, pn); } // sweeps across with the jet
    return smp(g, e[0] * (m && m.v || 1), r);
  }
  /* reloads of the support weapons that have no recording: the ElevenLabs take, timed to end as the gun is ready */
  function elReload(id) {
    const g = 'el_reload_' + id; if (id === 'rail') return elPlay('railcharge');
    if (!has(g)) return false; const T = (WEAPONS[id] || WEAPONS.rifle).reload || 1.5, len = SMP[g][0].duration, r = clamp(len / T, 0.8, 1.25);
    return smp(g, 0.5, r, Math.max(0, T - len / r - 0.03));
  }
  for (const k in EL) BANK['el_' + k] = ['el_' + k];
  for (const k of ['rocket', 'flame', 'arc', 'gl']) BANK['el_reload_' + k] = ['el_reload_' + k];
  for (const k of ['flame', 'fire', 'laser', 'gas', 'shield', 'chargehum', 'beam', 'engine']) BANK['el_loop_' + k] = ['el_loop_' + k];
  const SMP = Object.create(null);
  let loading = false, voiceT = 0;
  function loadSamples() {
    if (loading || !window.fetch) return; loading = true; loadGroups(Object.keys(BANK));
  }
  function loadGroups(groups) {
    const tag = (window.__VER ? '?v=' + window.__VER : ''), get = (f, tries) => fetch('sounds/' + f + '.ogg' + tag).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(e => tries > 0 ? new Promise(r => setTimeout(r, 1500)).then(() => get(f, tries - 1)) : Promise.reject(e)); // a flaky network gets one retry; the version tag stops stale files after an update
    for (const g of groups) for (const f of BANK[g]) get(f, 1)
      .then(b => new Promise((ok, bad) => { const pr = ctx.decodeAudioData(b, ok, bad); if (pr && pr.catch) pr.catch(bad); }))
      .then(buf => { (SMP[g] || (SMP[g] = [])).push(buf); })
      .catch(e => { if (window.__auDebug) console.warn('sample ' + f + ':', e && e.message); });
  }
  /* play a random variant of a group: vol, playback rate, delay, start offset and length (s; fades out over the last 30%) */
  function smp(g, vol, rate, delay, off, dur, out) {
    const L = SMP[g]; if (!L || !L.length) return false;
    let i = (Math.random() * L.length) | 0; if (L.length > 1 && i === L.i) i = (i + 1) % L.length; L.i = i; // never the same take twice in a row
    const b = L[i], t0 = ctx.currentTime + LAG + (delay || 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate || 1;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(vol, t0);
    if (dur) { gn.gain.setValueAtTime(vol, t0 + dur * 0.7); gn.gain.linearRampToValueAtTime(0.0001, t0 + dur); }
    s.connect(gn); gn.connect(dest(out)); s.start(t0, off || 0); if (dur) s.stop(t0 + dur + 0.02); track(s, t0, dur || (b.duration - (off || 0)) / (rate || 1));
    return true;
  }
  /* buffers outside BANK (music stems, long ambience beds): fetched when asked for, dropped by whoever holds them */
  function fetchBuf(path) {
    return fetch(path + (window.__VER ? '?v=' + window.__VER : '')).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, bad) => { const pr = ctx.decodeAudioData(b, ok, bad); if (pr && pr.catch) pr.catch(bad); }));
  }
  const has = (...gs) => gs.every(g => SMP[g] && SMP[g].length);
  /* sample versions: return false (nothing played) when their samples aren't ready, so play() falls back to S */
  const K = {
    /* guns: a recorded shot, a random variant with a small pitch shift. The machine gun and the revolver are the rifle and the .45 pitched down */
    shot() { return smp('gunRifle', 0.5, rand(0.97, 1.04)); },
    mg() { return smp('gunRifle', 0.62, 0.88 * rand(0.97, 1.03)); },
    smg() { return smp('gunSmg', 0.42, rand(0.97, 1.04)); },
    shotgun() { return smp('gunShotgun', 0.85, rand(0.96, 1.03)); },
    dmr() { return smp('gunDmr', 0.75, rand(0.97, 1.03)); },
    pistol() { return smp('gunPistol', 0.48, rand(0.97, 1.04)); },
    revolver() { return smp('gunRevolver', 0.8, 0.85 * rand(0.97, 1.03)); },
    mpistol() { return smp('gunMpistol', 0.38, rand(0.96, 1.05)); },
    rocket() { if (!has('thrust')) return false; tone(140, 0.05, 'square', 0.25, 0.5); hiss(0.06, 0.45, 1800, 1, 0.5, 0, 'lowpass', grit(3)); smp('thrust', 0.9, 1.3, 0, rand(0, 3), 0.85); tone(55, 0.5, 'sawtooth', 0.1, 2.2, 0.02); },
    gl() { if (!has('punchM')) return false; smp('punchM', 0.7, 0.7); tone(190, 0.14, 'sine', 0.6, 0.35); click(1200, 0.08); },
    flameon() { if (!has('thrust')) return false; smp('thrust', 0.7, 1.6, 0, rand(0, 3), 0.3); click(2800, 0.05); },
    reload(id) {
      if ((id === 'rocket' || id === 'rail' || id === 'flame' || id === 'arc' || id === 'gl') && elReload(id)) return;
      if (!has('metL', 'metM', 'tap')) return false;
      const d = WEAPONS[id] || WEAPONS.rifle, T = d.reload || 1.5;
      if (id === 'rocket') { smp('metH', 0.33, 0.9, 0.1); smp('doorClose', 0.23, 1.4, T * 0.8, 0, 0.3); return; }
      if (id === 'rail') { S.reload(id); return; }
      if (id === 'flame') { smp('metM', 0.29, 1, 0.1); hiss(0.6, 0.1, 2400, 1, 0.6, 0.3); smp('metH', 0.26, 1.2, T * 0.85); return; }
      if (id === 'arc') { smp('tap', 0.33, 1.2, 0.1); smp('field', 0.10, 1.2, T * 0.5, 0, 0.4); smp('metL', 0.26, 1.5, T * 0.9); return; }
      const rec = (g, len, lo, hi, vol) => { const r = clamp(len / T, lo, hi); return smp(g, vol, r, Math.max(0, T - len / r - 0.03)); }; // a recorded reload, timed to end as the gun is ready
      if (id === 'shotgun' && has('shell', 'rack')) { for (let i = 0; i < 4; i++) smp('shell', 0.5, rand(0.95, 1.08), 0.12 + i * (T - 0.75) / 4); smp('rack', 0.6, 1, T - 0.5); return; }
      if (d.side && rec('reloadPistol', 1.27, 0.8, 1.3, 0.55)) return;
      if (!d.side && (PRIMARIES.includes(id) || id === 'mg') && rec('reloadRifle', 1.33, id === 'mg' ? 0.78 : 0.85, 1.15, 0.6)) return;
      if (id === 'shotgun' || id === 'gl') { const n = id === 'gl' ? 3 : 4; for (let i = 0; i < n; i++) smp('tin', 0.29, rand(1.1, 1.3), 0.15 + i * T * 0.18); smp('metL', 0.33, 1, T * 0.92); return; }
      smp('tap', 0.33, 1.1, 0.05); smp(id === 'mg' ? 'metH' : 'metM', 0.5, id === 'mg' ? 0.9 : 1.1, T * 0.55); smp('metL', 0.29, 1.3, T * 0.85); smp('metL', 0.26, 1.6, T * 0.85 + 0.07);
    },
    equip() { if (!has('tap', 'metL')) return false; smp('tap', 0.22, 0.9); smp('metL', 0.16, 1.4, 0.1); },
    empty() { if (!has('tap')) return false; smp('tap', 0.4, 1.8); },
    nade() { if (!has('metL')) return false; smp('metL', 0.25, 2); hiss(0.22, 0.18, 2200, 1, 0.3, 0.04); },
    punch() { if (!has('punchH')) return false; smp('punchH', 0.7, rand(0.9, 1.1)); },
    slash() { if (!has('punchM')) return false; hiss(0.14, 0.28, 4200, 2, 0.3); smp('punchM', 0.45, 1.4); },
    hit() { return smp('squelch', 0.42, rand(0.9, 1.2)); }, // a shot going into flesh
    roar() { return smp('roarB', 0.7, rand(0.88, 1.05)); },
    chitter(n) { if (!has('bugvoice')) return false; const now = ctx.currentTime; if (now < voiceT) return; voiceT = now + rand(0.9, 2.2) / Math.sqrt(Math.min(6, n || 1)); smp('bugvoice', Math.min(0.3, 0.1 + 0.02 * (n || 1)), rand(0.9, 1.25)); }, // nearby bugs call out now and then, more often in a swarm
    die() { if (!has('splat', 'slime')) return false; smp('splat', 0.45, rand(0.8, 1.1)); smp('slime', 0.3, rand(1, 1.4), 0.02, 0, 0.3); },
    ping() { return smp('smack', 0.5, rand(0.95, 1.2)); }, // a shot stopped by armour
    acid() { if (!has('slime')) return false; smp('slime', 0.4, rand(1.3, 1.7), 0, 0, 0.25); },
    boom() { return smp('blastA', 0.85, rand(0.94, 1.06)); }, // grenades, rockets: crack and thump
    bigboom() { return smp('blastHeavy', 0.95, rand(0.92, 1.04)); }, // orbital shells, heavy bombs: deep roller
    jet(dir) { if (!has('jetEng')) return false; const t0 = ctx.currentTime, d = dir || 1, pn = ctx.createStereoPanner(); pn.connect(dest()); // engine sample swept across, pitch up then down
      pn.pan.setValueAtTime(-0.9 * d, t0); pn.pan.linearRampToValueAtTime(0.9 * d, t0 + 1.4);
      const s = ctx.createBufferSource(); s.buffer = SMP.jetEng[0]; s.playbackRate.setValueAtTime(0.8, t0); s.playbackRate.linearRampToValueAtTime(1.35, t0 + 0.6); s.playbackRate.linearRampToValueAtTime(0.7, t0 + 1.4);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.7, t0 + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
      s.connect(g); g.connect(pn); s.start(t0, rand(0, 3)); s.stop(t0 + 1.6); track(s, t0, 1.6); hiss(1.4, 0.2, 2000, 1.5, 0.5, 0.2, 'bandpass', pn, 0.4); },
    cluster() { if (!has('crunch')) return false; for (let i = 0; i < 12; i++) smp('crunch', 0.3, rand(1.5, 2.1), 0.28 + Math.random() * 0.55, 0, 0.3); },
    napalm() { if (!has('thrust')) return false; smp('thrust', 0.9, 0.7, 0.18, rand(0, 3), 1.4); tone(48, 1.2, 'sawtooth', 0.1, 1.5, 0.2, null, 0.1); },
    heavy() { if (!has('lowBoom')) return false; const t = (1400 / 2800) * 0.9 + 0.1; smp('lowBoom', 1, 0.75, t); tone(38, 2, 'sine', 0.6, 0.5, t); },
    barrage() { if (!has('lowThud')) return false; for (let i = 0; i < 3; i++) { tone(620, 0.32, 'square', 0.07, 1, i * 0.7); tone(470, 0.32, 'square', 0.07, 1, i * 0.7 + 0.35); }
      for (let i = 0; i < 14; i++) smp('lowThud', 0.28, rand(1.2, 1.5), 0.1 + i * 0.42, 0, 0.5); },
    laserup() { if (!has('field', 'lzL')) return false; smp('field', 0.45, 0.5); smp('lzL', 0.5, 0.55, 0.75); },
    gas() { if (!has('ooze')) return false; hiss(0.08, 0.3, 1500, 1, 0.5, 0, 'lowpass', grit(2)); smp('ooze', 0.6, 0.9, 0, 0, 1.6); hiss(1.6, 0.22, 4000, 0.8, 0.4, 0.02, 'highpass', null, 0.05); },
    stun() { if (!has('field', 'comp')) return false; smp('field', 0.6, 1.25); smp('comp', 0.35, 1.5, 0, rand(0, 3), 0.6); tone(70, 0.9, 'sine', 0.35, 0.6); },
    mortar() { if (!has('punchH')) return false; smp('punchH', 0.8, 0.55); tone(85, 0.35, 'sine', 0.45, 0.45); hiss(0.25, 0.25, 450, 6, 0.4, 0, 'bandpass'); },
    rsentry() { if (!has('thrust')) return false; tone(1200, 0.06, 'square', 0.05); K.rocket(); },
    mines() { if (!has('tin', 'metL')) return false; hiss(0.2, 0.25, 600, 1, 0.4); for (let i = 0; i < 12; i++) smp(Math.random() < 0.5 ? 'tin' : 'metL', 0.22, rand(1.2, 1.8), 0.15 + Math.random() * 0.6); },
    shielddown() { if (!has('field')) return false; smp('field', 0.32, 0.55); },
    shieldhit() { if (!has('glass')) return false; smp('glass', 0.18, rand(1.6, 2)); tone(rand(600, 800), 0.18, 'sine', 0.08, 0.8); },
    shieldbreak() { if (!has('glass')) return false; smp('glass', 0.6, 1); smp('field', 0.3, 0.6); },
    jump() { if (!has('thrust')) return false; smp('thrust', 1, 1.2, 0, rand(0, 3), 0.55); tone(60, 0.4, 'sawtooth', 0.1, 0.7); },
    mechstep() { if (!has('punchH', 'metH')) return false; smp('punchH', 0.7, rand(0.5, 0.58)); smp('metH', 0.18, rand(0.6, 0.7), 0.03); tone(40, 0.3, 'sine', 0.35, 0.6); },
    jumpland() { if (!has('punchH')) return false; smp('punchH', 0.55, 0.75); hiss(0.25, 0.3, 600, 1, 0.3); },
    nuke() { if (!has('lowBoom', 'crunchBig')) return false; smp('lowBoom', 1, 0.6); smp('crunchBig', 1, 0.55); smp('lowThud', 0.8, 0.5, 0.6); tone(32, 3.5, 'sine', 0.7, 0.5, 0.02); hiss(4, 0.5, 700, 1, 0.08, 0.05); },
    meteorhit() { if (!has('lowThud')) return false; smp('lowThud', 0.9, 0.75); tone(52, 0.9, 'sine', 0.6, 0.5); hiss(0.8, 0.45, 600, 0.7, 0.1); for (let i = 0; i < 4; i++) tone(rand(90, 160), 0.18, 'sine', 0.1, 0.5, 0.12 + i * 0.09); },
    heron() { if (!has('heronEng')) return false; smp('heronEng', 0.4, 0.9, 0, 0, 4); tone(90, 4, 'sawtooth', 0.03, 1.4, 0, null, 2); },
  };

  const S = {
    /* ---- primaries ---- */
    shot() { gun(0.5, 3000, 2200, 95, 1, 0.45, 2.5); }, // AR-7: punchy rifle crack
    smg() { gun(0.34, 3800, 2800, 130, 0.7, 0.25, 2); }, // SMG-9: light and snappy
    shotgun(noPump) { gun(0.75, 1800, 1500, 60, 2.2, 0.9, 4); if (noPump) return; click(1900, 0.09, 0.3); hiss(0.06, 0.12, 1400, 2, 1.6, 0.31, 'bandpass'); click(1500, 0.11, 0.42); clank(640, 0.05, 0.43); }, // SG-8: big boom, then the pump
    dmr(noBolt) { gun(0.65, 2600, 1800, 80, 1.5, 0.9, 3); if (!noBolt) click(2200, 0.05, 0.2); }, // MR-3: heavy single shot, long tail, bolt
    /* ---- sidearms ---- */
    pistol() { gun(0.36, 3500, 2600, 125, 0.75, 0.3, 2.2); click(2600, 0.03, 0.03); }, // PS-4: tight crack, slide snap
    revolver() { gun(0.72, 2100, 1400, 62, 1.7, 1.1, 3.8); tone(38, 0.25, 'sine', 0.35, 0.6); click(1700, 0.05, 0.22); }, // HR-6: a deep boom, then the hammer cocks
    mpistol() { gun(0.27, 4300, 3100, 150, 0.5, 0.16, 1.7); }, // MP-3: small, fast pops
    /* ---- support weapons ---- */
    mg() { gun(0.6, 2400, 1600, 70, 1.3, 0.55, 3); }, // M-90: heavy and chunky
    rocket() { tone(140, 0.05, 'square', 0.25, 0.5); hiss(0.06, 0.5, 1800, 1, 0.5, 0, 'lowpass', grit(3)); // RL-4: pop, then a roaring whoosh
      hiss(0.7, 0.42, 380, 1.4, 7, 0.02, 'bandpass', null, 0.04); tone(55, 0.5, 'sawtooth', 0.12, 2.2, 0.02); hiss(0.9, 0.12, 3000, 1, 0.5, 0.1, 'highpass'); },
    rail() { gun(0.7, 3200, 2000, 65, 1.7, 1.1, 3.5); tone(1760, 0.5, 'triangle', 0.025, 0.995, 0.01); }, // RG-2: a huge crack with a faint metal ring
    railcharge() { tone(180, 0.85, 'sawtooth', 0.02, 6, 0.05, null, 0.3); click(2200, 0.07, 0.9); clank(700, 0.05, 0.93); }, // capacitor spin-up while the rail reloads, then the slide locks
    flameon() { hiss(0.35, 0.35, 600, 1, 4, 0, 'bandpass', null, 0.03); tone(80, 0.3, 'sawtooth', 0.08, 1.6); click(2800, 0.06); }, // pilot light catching
    flameoff() { hiss(0.22, 0.18, 1800, 1, 0.25); },
    flame() { /* the stream itself is the 'flame' loop */ },
    arc() { // AT-3: crackling discharge with a buzzing core
      const t0 = rand(170, 230); tone(t0, 0.2, 'sawtooth', 0.12, 1.4); tone(t0 * 1.5, 0.15, 'square', 0.05, 0.6);
      for (let i = 0; i < 7; i++) hiss(0.025, rand(0.2, 0.45), rand(3000, 7000), 2, 1, i * 0.022 + Math.random() * 0.01, 'bandpass', grit(3));
      hiss(0.3, 0.12, 6000, 0.8, 0.3, 0.02, 'highpass'); },
    /* ---- support weapons with their own mechanics (04e-weapons2) ---- */
    chargefire() { gun(0.55, 4200, 1800, 55, 1.6, 1.2, 3); tone(1500, 0.45, 'sawtooth', 0.06, 0.2); tone(90, 0.6, 'sine', 0.4, 0.4); hiss(0.45, 0.2, 7000, 1, 0.3, 0, 'highpass'); }, // EC-9: an electric thunderclap with a falling whine
    chargeready() { tone(880, 0.08, 'sine', 0.08, 1); tone(1320, 0.14, 'sine', 0.07, 1, 0.08); }, // cooled down
    chargewarn() { tone(1900, 0.05, 'square', 0.04, 1); tone(1900, 0.05, 'square', 0.04, 1, 0.09); }, // full charge
    tube() { tone(120, 0.06, 'square', 0.3, 0.5); hiss(0.08, 0.6, 1500, 1, 0.5, 0, 'lowpass', grit(3)); hiss(0.8, 0.45, 320, 1.4, 6, 0.02, 'bandpass', null, 0.04); tone(48, 0.6, 'sawtooth', 0.14, 2, 0.02); hiss(1.1, 0.14, 3000, 1, 0.5, 0.1, 'highpass'); }, // DT-2: a deep pop and a long roar
    tubedrop() { clank(260, 0.1, 0); clank(330, 0.07, 0.17); clank(290, 0.04, 0.31); }, // a hollow tube bouncing on the ground
    acannon() { gun(0.75, 1900, 1100, 48, 1.8, 0.9, 3.6); tone(36, 0.3, 'sine', 0.35, 0.6); clank(500, 0.03, 0.04); }, // AC-5: a heavy, slow boom
    acclip() { click(1500, 0.08, 0); for (let i = 0; i < 5; i++) click(2100 + i * 40, 0.04, 0.08 + i * 0.06); clank(560, 0.09, 0.42); }, // five rounds stripped in
    acbolt() { click(1300, 0.1, 0); clank(420, 0.12, 0.14); click(2000, 0.08, 0.3); }, // bolt back and home
    sinkout() { clank(600, 0.08, 0); hiss(0.7, 0.25, 3200, 0.8, 0.4, 0.02, 'highpass', null, 0.03); }, // hot sink out with a hiss
    sinkin() { clank(720, 0.1, 0); click(2400, 0.07, 0.08); tone(400, 0.25, 'sine', 0.04, 3, 0.1); }, // fresh sink locks in and spins up
    vent() { hiss(1.2, 0.3, 2600, 0.7, 0.3, 0, 'bandpass', null, 0.02); tone(220, 0.3, 'sawtooth', 0.05, 0.5); }, // overheat
    gl() { tone(190, 0.16, 'sine', 0.9, 0.35); hiss(0.1, 0.6, 700, 1, 0.4, 0, 'lowpass', grit(2)); click(1200, 0.1); clank(420, 0.08, 0.05); }, // GL-6: hollow thunk
    /* ---- weapon handling ---- */
    reload(id) {
      const d = WEAPONS[id] || WEAPONS.rifle, T = d.reload || 1.5;
      if (id === 'rocket') { clank(300, 0.1, 0.1); hiss(0.2, 0.08, 900, 1, 1, 0.5, 'bandpass'); clank(520, 0.12, T * 0.85); return; } // tube in, lock
      if (id === 'rail') { S.railcharge(); return; }
      if (id === 'flame') { click(1600, 0.08, 0.1); hiss(0.6, 0.1, 2400, 1, 0.6, 0.3); clank(380, 0.1, T * 0.85); return; } // canister out, gas hiss, valve
      if (id === 'arc') { click(2000, 0.06, 0.1); tone(300, 0.6, 'sine', 0.05, 4, T * 0.5, null, 0.2); click(3000, 0.07, T * 0.9); return; } // battery swap and spin-up
      if (id === 'revolver') { click(1300, 0.08, 0.08); for (let i = 0; i < 6; i++) click(2400 + i * 60, 0.05, 0.4 + i * T * 0.09); clank(820, 0.07, T * 0.92); return; } // swing out, six rounds in, snap shut
      if (id === 'shotgun' || id === 'gl') { const n = id === 'gl' ? 3 : 4; for (let i = 0; i < n; i++) { click(1500, 0.07, 0.15 + i * T * 0.18); clank(700, 0.03, 0.16 + i * T * 0.18); } click(1900, 0.08, T * 0.92); return; } // shells in one by one
      click(1400, 0.07, 0.05); hiss(0.05, 0.06, 900, 2, 1, 0.08, 'bandpass'); // mag out
      clank(id === 'mg' ? 360 : 520, 0.08, T * 0.55); // mag in
      click(2200, 0.08, T * 0.85); click(1700, 0.08, T * 0.85 + 0.07); // charging handle
    },
    equip() { hiss(0.12, 0.07, 1200, 1, 0.6); click(1800, 0.06, 0.08); clank(600, 0.04, 0.12); },
    empty() { click(2600, 0.08); },
    throw() { hiss(0.2, 0.2, 2500, 1, 0.3); },
    nade() { tone(3200, 0.05, 'triangle', 0.05); hiss(0.22, 0.2, 2200, 1, 0.3, 0.04); }, // pin ping, toss
    smoke() { tone(260, 0.06, 'square', 0.12, 0.5); hiss(1.6, 0.28, 1800, 0.7, 0.35, 0.03, 'lowpass', null, 0.08); hiss(1.2, 0.08, 5000, 1, 0.6, 0.05, 'highpass'); }, // smoke can pops and hisses out
    /* ---- melee ---- */
    swing() { hiss(0.12, 0.18, 2600, 2, 0.4); },
    slash() { hiss(0.14, 0.3, 4200, 2, 0.3); tone(rand(300, 380), 0.08, 'sawtooth', 0.1, 0.4); },
    punch() { tone(110, 0.12, 'sine', 0.45, 0.5); hiss(0.08, 0.3, 900, 1, 0.5); },
    /* Perceptually different textures, including on browsers without Ogg. */
    metalhit() { if (!smp('metL', .23, 1.05)) clank(430, .09); },
    stonehit() { hiss(.075, .19, 1900, 1.8, .32, 0, 'bandpass'); if (!smp('tap', .17, .72)) hiss(.08, .14, 500, 1, .4); },
    fracture() { if (!smp('plate', .47, .85)) clank(320, .18); hiss(.23, .27, 3800, 1.4, .35, .01, 'bandpass'); },
    stagger() { if (!smp('punchH', .35, .7)) thump(98, .14, .32); hiss(.12, .19, 680, 1, .28); },
    lowmag() { if (!smp('tin', .36, 1.48, 0, 0, .12)) clank(1500, .15); click(900, .1, .068); },
    landwarn() { hiss(.28, .27, 2100, 4, .32, 0, 'bandpass'); click(650, .16); },
    heavyservo() { if (!smp('plate', .44, .54)) clank(135, .32); hiss(.63, .35, 200, 3, 6, .04, 'bandpass'); },
    heavygrowl() { hiss(.64, .42, 425, 3, .18, 0, 'bandpass', grit(2.4)); thump(68, .55, .37); },
    bugcall() { S.screech(); hiss(.52, .28, 720, 3, 3, 0, 'bandpass'); },
    machinecall() { S.spinup(); if (!smp('comp', .56, 1.4, 0, 0, .58)) hiss(.55, .28, 2900, 3, .4, 0, 'bandpass'); },
    codacall() { S.orbcharge(2); if (!smp('glass', .32, .62)) hiss(.5, .25, 4600, 2, .4); },
    /* ---- hits and bugs ---- */
    hit() { hiss(0.08, 0.3, rand(550, 650), 4, 0.7, 0, 'bandpass'); hiss(0.05, 0.1, 2500, 2, 0.5, 0.01, 'bandpass'); }, // wet thud
    die() { hiss(0.25, 0.25, 1200, 4, 0.2); tone(rand(200, 300), 0.2, 'sawtooth', 0.08, 0.3); hiss(0.18, 0.12, 400, 3, 0.5, 0.05, 'bandpass'); },
    ping() { tone(rand(2400, 3200), 0.08, 'triangle', 0.08, 0.7); hiss(0.03, 0.1, 5000, 3, 1, 0, 'bandpass'); }, // ricochet
    chitter(n) { const k = Math.min(4, 1 + (n / 4) | 0); for (let i = 0; i < k; i++) hiss(0.03, Math.min(0.15, 0.05 + 0.01 * n), rand(2500, 4500), 6, 1, i * 0.045, 'bandpass'); },
    step(n) { hiss(0.045, 0.035 * (n || 1), 500 + Math.random() * 300, 1.5, 0.8); tone(80 + Math.random() * 30, 0.05, 'sine', 0.05 * (n || 1), 0.7); }, // a footfall
    cough() { hiss(0.12, 0.14, 900, 2, 0.5); hiss(0.1, 0.12, 700, 2, 0.5, 0.18); },
    growl() { tone(95, 0.35, 'sawtooth', 0.12, 0.7); tone(142, 0.3, 'sawtooth', 0.05, 0.6, 0.03); hiss(0.25, 0.08, 700, 3, 0.6); }, // a hunter crouching to leap
    rumble() { tone(48, 1.4, 'sine', 0.35, 0.7); tone(72, 1.2, 'sawtooth', 0.07, 0.6); hiss(1.2, 0.12, 200, 1, 0.5); }, // the ground cracking open for a breach
    roar() { tone(70, 0.6, 'sawtooth', 0.18, 0.6); tone(105, 0.5, 'sawtooth', 0.08, 0.5); hiss(0.5, 0.2, 400, 2); },
    screech() { tone(rand(1500, 1800), 0.4, 'sawtooth', 0.05, 1.6); tone(rand(2300, 2600), 0.32, 'square', 0.025, 1.4, 0.03); hiss(0.35, 0.07, 3800, 5, 1.3, 0, 'bandpass'); }, // a Descant about to dive
    acid() { hiss(0.15, 0.15, 1800, 6, 0.5); hiss(0.25, 0.08, 500, 4, 0.6, 0.05, 'bandpass'); },
    /* ---- explosions ---- */
    boom() { hiss(0.05, 0.5, 2400, 1, 0.5, 0, 'lowpass', grit(3)); hiss(0.7, 0.6, 900, 1, 0.12); tone(68, 0.45, 'sine', 0.45, 0.45); pops(3, 0.4, 1500, 0.05, 0.1); },
    bigboom() { hiss(0.08, 0.6, 2000, 1, 0.4, 0, 'lowpass', grit(4)); hiss(1.3, 0.85, 600, 1, 0.08); tone(52, 0.9, 'sine', 0.6, 0.4); tone(44, 0.7, 'sine', 0.6, 0.6, 0.05); pops(6, 0.9, 1200, 0.06, 0.15); },
    /* ---- player ---- */
    hurt() { tone(160, 0.2, 'sawtooth', 0.25, 0.5); hiss(0.15, 0.2, 800); },
    stim() { hiss(0.08, 0.15, 5000, 2, 1, 0, 'bandpass'); hiss(0.3, 0.18, 6000, 1, 0.3, 0.05); tone(700, 0.3, 'sine', 0.15, 1.5, 0.05); },
    heart() { tone(55, 0.14, 'sine', 0.5, 0.7); tone(55, 0.12, 'sine', 0.38, 0.7, 0.2); },
    injury() { hiss(0.04, 0.3, 2600, 3, 0.5, 0, 'bandpass'); tone(120, 0.28, 'triangle', 0.28, 0.55); tone(380, 0.18, 'sine', 0.07, 0.6, 0.07); }, // a limb takes a bad hit: crack and a dull thud
    // the Tithe (04f-machines): bolts, servos, metal feet, the drop alarm and the Collector's engines
    bolt() { tone(rand(980, 1150), 0.09, 'sawtooth', 0.09, 0.3); hiss(0.05, 0.22, 3200, 2, 0.5, 0, 'bandpass', grit(2)); tone(rand(180, 220), 0.06, 'square', 0.08, 0.5); },
    hbolt() { tone(rand(520, 600), 0.14, 'sawtooth', 0.12, 0.35); hiss(0.08, 0.32, 1600, 1.5, 0.4, 0, 'bandpass', grit(3)); tone(90, 0.12, 'sine', 0.3, 0.5); },
    spinup() { tone(220, 0.7, 'sawtooth', 0.05, 4, 0, null, 0.3); tone(110, 0.7, 'square', 0.025, 3, 0, null, 0.3); },
    servo(n) { const k = Math.min(3, 1 + ((n || 1) / 5) | 0); for (let i = 0; i < k; i++) { const t = i * 0.07 + Math.random() * 0.05; tone(rand(340, 520), 0.16, 'sawtooth', 0.022, rand(1.3, 1.7), t); tone(rand(1400, 1800), 0.1, 'sine', 0.012, 0.8, t); } },
    mstep(n) { const v = n || 1; clank(rand(170, 230), 0.05 * v); tone(rand(55, 70), 0.12, 'sine', 0.14 * v, 0.6); hiss(0.05, 0.05 * v, 900, 2, 0.6, 0, 'bandpass'); },
    mdie(big) { clank(rand(280, 380), big ? 0.22 : 0.14); hiss(0.35, big ? 0.35 : 0.22, 2600, 3, 0.25, 0, 'bandpass'); tone(rand(700, 900), 0.3, 'square', 0.035, 0.15, 0.03); tone(rand(70, 90), 0.25, 'sine', big ? 0.4 : 0.2, 0.5); },
    dropalarm() { for (let i = 0; i < 3; i++) { tone(330, 0.28, 'square', 0.07, 2.6, i * 0.34, null, 0.02); tone(165, 0.28, 'sawtooth', 0.05, 2.6, i * 0.34, null, 0.02); } }, // three rising whoops
    dropship() { hiss(2.6, 0.28, 320, 1, 2.2, 0, 'lowpass', null, 0.8); tone(58, 2.6, 'sawtooth', 0.05, 1.5, 0, null, 0.8); tone(116, 2.2, 'square', 0.015, 1.4, 0.3, null, 0.6); },
    rlaunch() { tone(150, 0.12, 'square', 0.12, 0.5); hiss(0.6, 0.35, 1500, 1, 0.35, 0, 'lowpass', grit(2)); tone(90, 0.5, 'sawtooth', 0.06, 2, 0.05); },
    lockon() { tone(1760, 0.05, 'square', 0.05); },
    fabpress() { tone(72, 0.3, 'sine', 0.25, 0.5); clank(240, 0.08, 0.05); hiss(0.25, 0.1, 700, 1, 0.5, 0.05); },
    // the Coda (04h-coda): glass chimes, orbs, blinks, shields, rifts, the Requiem's feet
    chime(n) { const k = Math.min(3, 1 + ((n || 1) / 5) | 0); for (let i = 0; i < k; i++) { const t = i * 0.08 + Math.random() * 0.06, f = rand(1400, 2400); tone(f, 0.35, 'sine', 0.016, 1.02, t, null, 0.01); tone(f * 1.5, 0.25, 'sine', 0.008, 0.98, t + 0.02); } },
    orbcharge(n) { const f = n === 2 ? 110 : n === 1 ? 600 : 300; tone(f, 0.7, 'sine', 0.06, 3, 0, null, 0.3); tone(f * 2.01, 0.7, 'triangle', 0.02, 3, 0, null, 0.3); },
    orb() { tone(900, 0.35, 'sine', 0.12, 0.3); tone(450, 0.4, 'triangle', 0.06, 0.4); hiss(0.3, 0.12, 2400, 2, 0.4, 0, 'bandpass'); },
    blink() { tone(2400, 0.12, 'sine', 0.08, 0.25); hiss(0.1, 0.18, 4000, 3, 0.3, 0, 'bandpass'); tone(300, 0.1, 'sine', 0.1, 2); },
    cshield() { tone(rand(1100, 1300), 0.08, 'triangle', 0.05, 0.8); hiss(0.05, 0.08, 6000, 2, 1, 0, 'highpass'); },
    cpop(big) { for (let i = 0; i < (big ? 10 : 6); i++) tone(rand(1800, 4200), 0.12, 'sine', 0.04, rand(0.6, 1.2), Math.random() * 0.12); hiss(0.35, big ? 0.35 : 0.22, 5000, 1, 0.3, 0, 'highpass'); tone(160, 0.3, 'sine', 0.2, 0.5); },
    cshup() { tone(500, 0.4, 'sine', 0.05, 2.4, 0, null, 0.15); tone(1000, 0.3, 'sine', 0.02, 2, 0.1, null, 0.1); },
    cdie(big) { for (let i = 0; i < (big ? 8 : 4); i++) tone(rand(1500, 3500), 0.18, 'sine', 0.035, 0.5, Math.random() * 0.1); hiss(0.3, big ? 0.3 : 0.16, 3500, 2, 0.4, 0, 'bandpass'); tone(rand(90, 120), 0.3, 'sine', big ? 0.35 : 0.15, 0.5); },
    riftopen() { tone(55, 1.8, 'sawtooth', 0.05, 2.5, 0, null, 0.8); tone(220, 1.6, 'sine', 0.04, 4, 0.2, null, 0.7); hiss(1.6, 0.18, 800, 2, 4, 0, 'bandpass', null, 0.8); },
    cstep(n) { const v = n || 1; thump(rand(48, 60), 0.35, 0.3 * v); tone(rand(900, 1200), 0.4, 'sine', 0.025 * v, 0.98, 0.02); },
    pdeath() { tone(140, 0.7, 'sawtooth', 0.3, 0.3); tone(55, 1, 'sine', 0.5, 0.5, 0.1); },
    /* ---- interface ---- */
    beep(n) { tone(520 + (n || 0) * 80, 0.06, 'square', 0.12); },
    err() { tone(90, 0.22, 'sawtooth', 0.22, 0.9); hiss(0.18, 0.18, 1200, 2); },
    lock() { tone(880, 0.07, 'square', 0.14); tone(1320, 0.14, 'square', 0.14, 1, 0.07); },
    ready() { tone(660, 0.08, 'square', 0.12); tone(990, 0.12, 'square', 0.12, 1, 0.08); },
    pickup() { tone(440, 0.08, 'triangle', 0.2); tone(660, 0.08, 'triangle', 0.2, 1, 0.08); tone(880, 0.12, 'triangle', 0.2, 1, 0.16); },
    done() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.22, 1, i * 0.1)); },
    alarm() { tone(440, 0.3, 'sawtooth', 0.15, 0.7); tone(440, 0.3, 'sawtooth', 0.15, 0.7, 0.35); },
    tick() { tone(1400, 0.03, 'square', 0.08); },
    killtick(n) { const k = Math.pow(2, (Math.min(n || 1, 10) - 1) / 12 * 2); tone(820 * k, 0.05, 'triangle', 0.1); tone(1640 * k, 0.04, 'sine', 0.05, 1, 0.02); }, // kill confirm: climbs a whole tone-step per chained kill
    crit() { tone(1900, 0.07, 'square', 0.09); tone(2850, 0.12, 'triangle', 0.08, 1, 0.035); hiss(0.05, 0.1, 6000, 3, 1, 0, 'bandpass'); }, // weak-spot hit
    sting() { [196, 247, 294].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.12, 1, i * 0.12)); tone(98, 0.9, 'sine', 0.3, 1, 0.1); },
    victory() { [523, 659, 784].forEach((f, i) => tone(f, 0.5, 'triangle', 0.18, 1, i * 0.12)); [1046, 1318].forEach((f, i) => tone(f, 0.9, 'triangle', 0.2, 1, 0.4 + i * 0.1)); tone(131, 1.2, 'sine', 0.3, 1, 0.4); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.22, 1, i * 0.18)); },
    upload() { tone(880, 0.05, 'sine', 0.06); },
    zap() { hiss(0.25, 0.35, 6000, 0.8, 0.3); tone(rand(900, 1400), 0.18, 'sawtooth', 0.08, 0.2); },
    /* ---- stratagem plumbing ---- */
    beacon() { tone(1500, 0.05, 'sine', 0.12); },
    beaconland() { clank(900, 0.08); tone(1500, 0.05, 'sine', 0.12, 1, 0.05); },
    whistle() { whistleTone(1900, 380, 0.8, 0.08); hiss(0.8, 0.05, 2500, 3, 0.3, 0, 'bandpass', null, 0.3); }, // falling shell
    pod() { hiss(0.9, 0.4, 3000, 1, 0.1); },
    podfall() { tone(300, 1.05, 'sine', 0.1, 4.6); hiss(1.05, 0.25, 600, 2, 5); }, // rising whine as the pod falls
    podland() { hiss(0.6, 0.7, 700, 1, 0.15); tone(70, 0.4, 'sine', 0.45, 0.4); tone(900, 0.15, 'square', 0.1, 0.6, 0.04); tone(1350, 0.12, 'triangle', 0.1, 0.7, 0.07); }, // boom + metal clank
    podopen() { hiss(0.5, 0.16, 3500, 1, 0.4, 0.25, 'highpass'); clank(480, 0.08, 0.3); clank(560, 0.07, 0.42); }, // hydraulic hiss as the petals open
    jet(dir) { // doppler scream panned across its path
      const t0 = ctx.currentTime, d = dir || 1, pn = ctx.createStereoPanner(); pn.connect(dest());
      pn.pan.setValueAtTime(-0.9 * d, t0); pn.pan.linearRampToValueAtTime(0.9 * d, t0 + 1.4);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(180, t0); o.frequency.linearRampToValueAtTime(420, t0 + 0.6); o.frequency.linearRampToValueAtTime(140, t0 + 1.4);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.1, t0 + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
      o.connect(g); g.connect(pn); o.start(t0); o.stop(t0 + 1.6); track(o, t0, 1.6);
      const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.5;
      f.frequency.setValueAtTime(800, t0); f.frequency.exponentialRampToValueAtTime(3000, t0 + 0.6); f.frequency.exponentialRampToValueAtTime(600, t0 + 1.4);
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t0); g2.gain.exponentialRampToValueAtTime(0.5, t0 + 0.6); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
      s.connect(f); f.connect(g2); g2.connect(pn); s.start(t0); s.stop(t0 + 1.6); track(s, t0, 1.6);
    },
    /* ---- stratagems: one signature sound each (the bombs themselves use boom/bigboom) ---- */
    strafe() { const t0 = 0.04 + (1400 - 220) / 2800 * 0.9 - 0.06; for (let i = 0; i < 16; i++) { const t = t0 + i * 0.029; hiss(0.04, 0.35, 1800, 1, 0.5, t, 'bandpass', grit(4)); hiss(0.08, 0.2, 900, 1, 0.3, t); tone(70, 0.06, 'sine', 0.3, 0.5, t); } }, // the jet's autocannon: a fast BRRRT along the run
    precision() { hiss(0.03, 0.5, 4000, 1, 0.5, 0, 'lowpass', grit(4)); tone(60, 0.5, 'sine', 0.5, 0.5, 0.02); hiss(1.2, 0.25, 900, 1, 0.1, 0.03); }, // the shell slams in
    cluster() { pops(22, 0.55, 1700, 0.18, 0.28); }, // bomblets popping like a string of firecrackers
    napalm() { hiss(1.4, 0.5, 220, 1, 6, 0.18, 'lowpass', null, 0.12); tone(48, 1.2, 'sawtooth', 0.12, 1.5, 0.2, null, 0.1); hiss(1.2, 0.12, 2400, 2, 0.6, 0.3, 'bandpass'); }, // whoomp of the fire sheet catching
    heavy() { const t = (1400 / 2800) * 0.9 + 0.1; tone(38, 2.2, 'sine', 0.75, 0.5, t); hiss(2.4, 0.5, 260, 1, 0.3, t); pops(10, 1.6, 900, 0.07, t + 0.3); }, // a deep sub-bass drop and rolling rumble after the big one
    barrage() { for (let i = 0; i < 3; i++) { tone(620, 0.32, 'square', 0.07, 1, i * 0.7); tone(470, 0.32, 'square', 0.07, 1, i * 0.7 + 0.35); } // klaxon, then distant guns from the destroyer
      for (let i = 0; i < 14; i++) { const t = 0.1 + i * 0.42; tone(45, 0.4, 'sine', 0.2, 0.6, t); hiss(0.5, 0.1, 300, 1, 0.5, t); } },
    laserup() { tone(110, 0.8, 'sawtooth', 0.06, 4, 0, null, 0.5); hiss(0.8, 0.1, 1500, 3, 4, 0, 'bandpass', null, 0.6); hiss(0.05, 0.4, 7000, 1, 1, 0.78, 'highpass'); tone(880, 0.4, 'sawtooth', 0.08, 0.3, 0.78); }, // charge-up, then the beam strikes
    gas() { hiss(0.08, 0.3, 1500, 1, 0.5, 0, 'lowpass', grit(2)); hiss(1.6, 0.3, 4000, 0.8, 0.4, 0.02, 'highpass', null, 0.05); hiss(1.2, 0.15, 500, 2, 0.6, 0.1, 'bandpass'); }, // canister pops, gas hisses out
    flare(pop) { if (pop) { hiss(0.12, 0.35, 2500, 1, 0.5, 0, 'bandpass'); tone(520, 0.08, 'triangle', 0.15, 0.6); hiss(2.4, 0.06, 3200, 0.8, 0.7, 0.08, 'highpass', null, 0.3); return; } tone(90, 0.18, 'sine', 0.4, 0.5); hiss(0.9, 0.18, 900, 1.5, 4, 0.02, 'bandpass'); }, // launch thump and a rising hiss; pop = it ignites and fizzes
    gust(v) { const a = clamp(v || 0.5, 0.05, 1); hiss(2.6, 0.22 * a, 260, 0.7, 3.2, 0, 'bandpass', null, 0.9); hiss(2.2, 0.08 * a, 1400, 2, 0.6, 0.3, 'bandpass', null, 0.8); }, // wind rising and falling
    stun() { tone(70, 0.9, 'sine', 0.4, 0.6); const o = tone(400, 0.7, 'sawtooth', 0.1, 4); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 23; lg.gain.value = 120; l.connect(lg); lg.connect(o.frequency); l.start(); l.stop(ctx.currentTime + 0.75); // electric pulse
      for (let i = 0; i < 6; i++) tone(rand(2000, 4000), 0.15, 'triangle', 0.04, 1.5, 0.1 + i * 0.07); hiss(0.6, 0.2, 6000, 1, 0.2, 0, 'highpass'); },
    deploy() { const o = tone(160, 0.6, 'sawtooth', 0.05, 3.5, 0.15, null, 0.1); click(2000, 0.07, 0.75); click(1600, 0.07, 0.82); tone(1320, 0.08, 'square', 0.05, 1, 0.9); }, // turret unfolds: servo whir, locks, ready blip
    sentry() { gun(0.32, 3400, 2400, 110, 0.8, 0.2, 2); }, // sentry: lighter automatic fire
    mortar() { tone(85, 0.35, 'sine', 0.5, 0.45); hiss(0.25, 0.3, 450, 6, 0.4, 0, 'bandpass'); hiss(0.1, 0.3, 1200, 1, 0.3, 0, 'lowpass', grit(2)); clank(260, 0.06, 0.05); }, // hollow tube thoomp
    rsentry() { tone(1200, 0.06, 'square', 0.05); S.rocket(); }, // lock tone, then the rocket
    /* round-6 stratagems (05d-arsenal) */
    kestrel() { tone(1500, 0.05, 'square', 0.06); tone(1900, 0.05, 'square', 0.06, 1, 0.05); S.rocket(); }, // seeker chirp, then the launch
    locktone(k) { tone(700 + (k || 0) * 900, 0.05, 'square', 0.05); }, // climbs as the lock builds
    locked() { tone(1800, 0.25, 'square', 0.07); tone(2400, 0.25, 'sine', 0.05); },
    arczap() { hiss(0.22, 0.4, 5500, 0.8, 0.3, 0, 'bandpass', grit(3)); tone(rand(120, 160), 0.2, 'sawtooth', 0.12, 0.6); tone(rand(1400, 2000), 0.12, 'sawtooth', 0.05, 0.3); },
    lance() { tone(2400, 0.12, 'sawtooth', 0.08, 0.2); hiss(0.05, 0.7, 6000, 1, 0.4, 0, 'lowpass', grit(5)); thump(40, 0.8, 0.6); tone(50, 1.2, 'sine', 0.5, 0.5, 0.02); hiss(1.6, 0.25, 700, 1, 0.2, 0.05); }, // a crack from orbit and a deep boom
    creep() { for (let i = 0; i < 2; i++) { tone(560, 0.3, 'square', 0.07, 1, i * 0.6); tone(420, 0.3, 'square', 0.07, 1, i * 0.6 + 0.3); } for (let i = 0; i < 9; i++) { const t = 0.2 + i * 0.9; tone(42, 0.4, 'sine', 0.2, 0.6, t); hiss(0.4, 0.08, 300, 1, 0.5, t); } }, // klaxon, then the guns walk
    veil() { for (let i = 0; i < 5; i++) { tone(46, 0.3, 'sine', 0.18, 0.6, i * 0.09); } hiss(1.2, 0.12, 2200, 0.8, 0.5, 0.1, 'lowpass'); },
    pavise() { clank(rand(300, 420), 0.09, 0); thump(110, 0.12, 0.3); },
    pavbreak() { clank(200, 0.12, 0); clank(160, 0.1, 0.06); hiss(0.4, 0.2, 1500, 1, 0.4); tone(90, 0.3, 'sawtooth', 0.1, 0.5); },
    dog() { gun(0.18, 4500, 3200, 160, 0.5, 0.1, 1.5); }, // guard dog: small-calibre pops
    mines() { hiss(0.2, 0.3, 600, 1, 0.4); for (let i = 0; i < 14; i++) clank(rand(900, 2200), 0.04, 0.15 + Math.random() * 0.6); }, // scattered mines clinking down
    minearm() { tone(2400, 0.04, 'square', 0.03); },
    minetrip() { tone(1800, 0.04, 'square', 0.1); click(900, 0.1, 0.01); },
    shieldup() { [220, 277, 330, 440].forEach((f, i) => tone(f, 0.9, 'sine', 0.08, 1.02, i * 0.06, null, 0.15)); hiss(0.8, 0.1, 5000, 1, 0.6, 0, 'highpass', null, 0.2); }, // dome hums up
    shielddown() { [440, 330, 220].forEach((f, i) => tone(f, 0.5, 'sine', 0.08, 0.7, i * 0.08)); hiss(0.4, 0.15, 4000, 1, 0.3, 0, 'highpass'); },
    shieldhit() { tone(rand(600, 800), 0.18, 'sine', 0.12, 0.8); hiss(0.1, 0.15, 3500, 3, 0.6, 0, 'bandpass'); },
    shieldbreak() { for (let i = 0; i < 8; i++) tone(rand(1500, 4500), 0.25, 'triangle', 0.05, 0.7, i * 0.02); hiss(0.3, 0.3, 5000, 1, 0.2, 0, 'highpass'); tone(300, 0.4, 'sine', 0.15, 0.3); }, // glassy shatter
    jump() { hiss(0.5, 0.5, 900, 1, 0.35, 0, 'bandpass', grit(2), 0.02); tone(60, 0.4, 'sawtooth', 0.15, 0.7); hiss(0.4, 0.15, 3000, 1, 0.4, 0.05, 'highpass'); }, // thruster burst
    jumpland() { thump(90, 0.2, 0.5); hiss(0.25, 0.4, 600, 1, 0.3); clank(500, 0.05, 0.02); },
    supply() { hiss(0.12, 0.15, 3000, 1, 0.5, 0, 'bandpass'); click(1500, 0.08, 0.1); clank(500, 0.07, 0.15); S.pickup(); }, // zip, clack, then the chime
    nuke() { hiss(0.1, 0.8, 2000, 1, 0.3, 0, 'lowpass', grit(5)); hiss(4.5, 1, 900, 1, 0.06, 0.02); tone(36, 3.5, 'sine', 0.8, 0.5, 0.02); tone(28, 4, 'sine', 0.6, 0.7, 0.4); // a long, rolling blast
      pops(18, 3, 700, 0.08, 0.5); hiss(3, 0.3, 200, 1, 0.5, 1, 'lowpass', null, 0.6); },
    /* meteors: a smooth, swelling rumble as the rock falls (no hiss, no vibrato), then a deep clean thud */
    meteorfall() { const o = tone(70, 1.3, 'sine', 0.22, 0.6, 0, null, 1.0); hiss(1.3, 0.3, 160, 0.7, 3.5, 0, 'lowpass', null, 1.05); tone(140, 1.2, 'triangle', 0.04, 0.55, 0.1, null, 0.9); },
    meteorhit() { tone(58, 0.9, 'sine', 0.75, 0.45); tone(36, 1.1, 'sine', 0.55, 0.7, 0.02); hiss(0.9, 0.6, 700, 0.7, 0.1); hiss(0.2, 0.25, 1400, 0.7, 0.3); for (let i = 0; i < 4; i++) tone(rand(90, 160), 0.18, 'sine', 0.12, 0.5, 0.12 + i * 0.09); }, // thump, earth crunch, falling rubble
    siren() { for (let i = 0; i < 2; i++) tone(330, 0.9, 'sawtooth', 0.12, 2.2, i * 0.95, null, 0.3); },
    /* colonist evacuation and the Sunder Charge (06c) */
    doors() { tone(60, 1.4, 'sawtooth', 0.05, 1.3, 0, null, 0.2); hiss(1.4, 0.18, 500, 2, 1.6, 0, 'bandpass', null, 0.2); clank(260, 0.1, 1.35); thump(70, 0.3, 0.4, 1.35); }, // blast doors grind open
    rescue() { [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.08, 1, i * 0.07)); }, // a colonist made it to the pad
    yelp() { tone(rand(650, 900), 0.16, 'sawtooth', 0.04, 0.6, 0, null, 0.02); hiss(0.1, 0.05, 1800, 3, 0.7, 0, 'bandpass'); },
    armed() { tone(220, 0.22, 'square', 0.11); tone(440, 0.22, 'square', 0.1, 1, 0.24); tone(880, 0.4, 'square', 0.1, 1, 0.48); thump(50, 0.4, 0.5, 0.48); }, // three rising chirps and a thud
    chargetick(hot) { tone(hot ? 1500 : 1000, 0.07, 'square', 0.12); tone(hot ? 750 : 500, 0.05, 'square', 0.06); },
    /* emplacements and pings (05c) */
    hmg() { gun(0.75, 2100, 1300, 60, 1.5, 0.6, 3.5); tone(85, 0.1, 'sine', 0.2, 0.6); }, // heavier and slower than the M-90
    atgun() { thump(48, 0.6, 0.9); tone(70, 0.5, 'sawtooth', 0.12, 0.4); hiss(0.35, 0.4, 1400, 0.8, 0.4, 0, 'lowpass', grit(4)); clank(400, 0.08, 0.35); }, // a deep boom, then the breech
    empmount(n) { clank(n ? 520 : 300, 0.08, 0); tone(n ? 160 : 110, 0.25, 'sawtooth', 0.05, 1.8, 0.05, null, 0.05); clank(700, 0.05, 0.22); },
    overheat() { hiss(1.2, 0.18, 3000, 1, 0.5, 0, 'highpass'); tone(900, 0.3, 'square', 0.06, 0.5); },
    wallup() { tone(60, 0.6, 'sawtooth', 0.08, 2.5, 0, null, 0.1); hiss(0.6, 0.15, 600, 1, 1.5); },
    wallhit() { clank(rand(180, 260), 0.07, 0); thump(90, 0.12, 0.25); },
    pingmark(off) { tone(off ? 1200 : 900, 0.07, 'sine', 0.12); tone(off ? 900 : 1350, 0.1, 'sine', 0.12, 1, 0.07); },
    pingtag() { [1100, 1400, 1100].forEach((f, i) => tone(f, 0.06, 'square', 0.07, 1, i * 0.06)); },
    /* the walker */
    mechstep() { thump(55, 0.35, 0.7); tone(38, 0.3, 'sine', 0.35, 0.6); clank(320, 0.06, 0.03); hiss(0.18, 0.12, 900, 1, 0.4, 0.02); }, // heavy foot down, servo clank
    mechgun() { gun(0.7, 1900, 1200, 55, 1.6, 0.6, 3.5); tone(70, 0.18, 'sine', 0.3, 0.5); }, // autocannon: deeper and fatter than the MG
    mechboot() { tone(90, 0.6, 'sawtooth', 0.06, 2.2, 0, null, 0.2); [330, 440, 660].forEach((f, i) => tone(f, 0.12, 'square', 0.04, 1, 0.3 + i * 0.1)); clank(500, 0.06, 0.05); }, // hatch, servo spin-up, three chirps
    /* the Dustjack rover (05c-rover) */
    roverstart() { [0, 0.12, 0.24].forEach(d => { tone(48, 0.1, 'sawtooth', 0.12, 1.3, d); hiss(0.08, 0.08, 400, 1, 1, d); }); tone(70, 0.5, 'sawtooth', 0.1, 1.6, 0.36, null, 0.05); thump(55, 0.25, 0.4, 0.36); }, // starter cranks, the engine catches
    rovergun() { gun(0.45, 2800, 1700, 95, 0.8, 0.3, 2.4); clank(900, 0.03, 0.01); }, // light roof gun
    roverhot() { hiss(1.2, 0.2, 3000, 1.5, 0.4, 0, 'highpass', null, 0.05); tone(700, 0.25, 'square', 0.05, 0.5); }, // the gun overheats: steam
    crash(v) { const k = clamp(v || 0.5, 0.2, 1); clank(rand(140, 200), 0.25 * k, 0); thump(48, 0.4, 0.8 * k); hiss(0.35, 0.3 * k, 1400, 1, 0.3, 0, 'lowpass', grit(2.5)); clank(rand(420, 520), 0.12 * k, 0.04); }, // metal into rock
    ram(big) { thump(big ? 60 : 90, 0.22, big ? 0.8 : 0.5); hiss(0.12, 0.25, 900, 1, 0.3, 0, 'lowpass', grit(2)); if (big) clank(170, 0.2, 0.02); }, // a bug under the bumper
    skid() { hiss(0.22, 0.07, rand(2200, 2800), 7, 0.85, 0, 'bandpass', null, 0.03); }, // tyres sliding
    heron() { tone(90, 4, 'sawtooth', 0.05, 1.4, 0, null, 2); hiss(4, 0.25, 1200, 1.5, 1.8, 0, 'bandpass', null, 2); const o = tone(46, 4, 'square', 0.04, 1, 0, null, 2); }, // dropship turbines spooling in
  };
  /* ---- loops ---- */
  const LOOP_DEF = {
    flame: { start: 'flameon', stop: 'flameoff', make(g) { // roar + crackle + low rumble (+ the thruster sample when loaded)
      if (has('thrust')) { const t = bed('thrust', 1.25); const tg = ctx.createGain(); tg.gain.value = 1.6; t.connect(tg); tg.connect(g); }
      const n = src(true); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; f.Q.value = 0.7; n.connect(f); f.connect(g);
      const n2 = src(true); const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 380; b.Q.value = 1.2; const bg = ctx.createGain(); bg.gain.value = 1.4; n2.connect(b); b.connect(bg); bg.connect(g);
      lfo(bg.gain, 11, 0.5); const c = crackle(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800; c.connect(hp); hp.connect(g); }, vol: 0.32 },
    fire: { make(g) { const c = crackle(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200; c.connect(hp); hp.connect(g);
      const n = src(true); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; const fg = ctx.createGain(); fg.gain.value = 0.9; n.connect(f); f.connect(fg); fg.connect(g); lfo(fg.gain, 0.7, 0.4); }, vol: 0.35 },
    laser: { make(g) { if (has('hum')) { const h = bed('hum', 1.4); const hg = ctx.createGain(); hg.gain.value = 1.2; h.connect(hg); hg.connect(g); } const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2; f.connect(g); lfo(f.frequency, 6, 350);
      for (const fr of [70, 70.8, 140.5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); }
      const n = src(true); const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 5000; const hg = ctx.createGain(); hg.gain.value = 0.25; n.connect(h); h.connect(hg); hg.connect(g); }, vol: 0.4 },
    gas: { make(g) { if (has('ooze')) { const o = bed('ooze', 0.8); const og = ctx.createGain(); og.gain.value = 2.5; o.connect(og); og.connect(g); } const n = src(true); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2000; f.Q.value = 0.7; n.connect(f); f.connect(g); lfo(f.frequency, 0.4, 600);
      const n2 = src(true); const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 260; l.Q.value = 6; n2.connect(l); l.connect(g); lfo(l.frequency, 6, 120); }, vol: 0.16 },
    shield: { make(g) { const t = ctx.createGain(); t.gain.value = 0.7; t.connect(g); lfo(t.gain, 3.5, 0.25);
      for (const [fr, ty] of [[110, 'sine'], [165.4, 'sine'], [220.9, 'triangle']]) { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = fr; o.connect(t); o.start(); } }, vol: 0.12 },
  };
  /* support weapons (04e-weapons2): the charge hum climbs in pitch, the heat beam sizzles; AU.tune(name, k) moves them */
  const TUNE = Object.create(null);
  LOOP_DEF.chargehum = { make(g) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.connect(g); const t = ctx.createGain(); t.gain.value = 0.8; t.connect(f); lfo(t.gain, 9, 0.2); const os = [];
    for (const [fr, ty] of [[110, 'sawtooth'], [220.7, 'sine'], [331, 'triangle']]) { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = fr; o.connect(t); o.start(); os.push([o, fr]); }
    TUNE.chargehum = k => { const now = ctx.currentTime; for (const [o, fr] of os) o.frequency.setTargetAtTime(fr * (1 + k * 2.2), now, 0.04); f.frequency.setTargetAtTime(1400 + k * 2400, now, 0.05); }; }, vol: 0.12 };
  LOOP_DEF.beam = { make(g) { const n = src(true); const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 2200; b.Q.value = 1.4; n.connect(b); b.connect(g); const c = crackle(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; c.connect(hp); hp.connect(g);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const fg = ctx.createGain(); fg.gain.value = 0.6; f.connect(fg); fg.connect(g); lfo(fg.gain, 13, 0.25); const os = [];
    for (const fr of [95, 190.6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); os.push([o, fr]); }
    TUNE.beam = k => { const now = ctx.currentTime; for (const [o, fr] of os) o.frequency.setTargetAtTime(fr * (1 + k * 0.5), now, 0.05); b.frequency.setTargetAtTime(2200 + k * 1800, now, 0.05); }; }, vol: 0.2 };
  LOOP_DEF.engine = { make(g) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 2; f.connect(g); const t = ctx.createGain(); t.gain.value = 0.9; t.connect(f); lfo(t.gain, 18, 0.25); const os = []; // the rover's engine: a rough two-stroke growl, pitch follows speed
    for (const [fr, ty] of [[38, 'sawtooth'], [57.3, 'square'], [76.5, 'sawtooth']]) { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = fr; o.connect(t); o.start(); os.push([o, fr]); }
    const n = src(true); const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 180; b.Q.value = 1.5; const ng = ctx.createGain(); ng.gain.value = 0.6; n.connect(b); b.connect(ng); ng.connect(g);
    TUNE.engine = k => { const now = ctx.currentTime; for (const [o, fr] of os) o.frequency.setTargetAtTime(fr * (1 + k * 1.8), now, 0.08); f.frequency.setTargetAtTime(500 + k * 1300, now, 0.1); b.frequency.setTargetAtTime(180 + k * 500, now, 0.1); }; }, vol: 0.16 };
  /* ElevenLabs loops (seamless takes): [volume, playback rate from the tune value] */
  const ELLOOP = { flame: [0.5], fire: [0.45], laser: [0.55], gas: [0.35], shield: [0.22], chargehum: [0.3, k => 1 + k * 1.2], beam: [0.45, k => 1 + k * 0.3], engine: [0.4, k => 0.75 + k * 0.9] };
  function tune(name, k) { if (ctx && TUNE[name]) TUNE[name](k); }
  const LOOPS = Object.create(null);
  function src(loop) { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random()); return s; }
  function bed(g, rate) { const s = ctx.createBufferSource(); s.buffer = SMP[g][0]; s.loop = true; s.playbackRate.value = rate || 1; s.start(0, Math.random() * s.buffer.duration); return s; }
  function crackle() { const s = ctx.createBufferSource(); s.buffer = crackleBuf; s.loop = true; s.start(0, Math.random() * 2); return s; }
  function lfo(param, hz, depth) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); }
  function loop(name, vol, x, y) {
    if (!ctx || !SAVE.sound || !LOOP_DEF[name] || (LOOP_DEF[name].group && !has(LOOP_DEF[name].group))) return;
    let v = vol == null ? 1 : vol, pn = 0, fc = 20000;
    if (x != null) { const r = spatial(x, y, LOOP_DEF[name].range); if (!r) return; v *= r.v; pn = r.p; fc = r.fc; }
    let L = LOOPS[name];
    const eg = LOOP_DEF[name].group || 'el_loop_' + name, el = has(eg) && ELLOOP[name];
    if (L && el && !L.el) { L.out.gain.cancelScheduledValues(0); L.out.gain.value = 0; L.out.disconnect(); L = LOOPS[name] = null; } // the recording arrived after the synth loop was built
    if (!L) {
      const D = LOOP_DEF[name], g = ctx.createGain(), out = ctx.createGain(), air = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), send = ctx.createGain();
      air.type = 'lowpass'; air.Q.value = .4; air.frequency.value = 20000;
      out.gain.value = 0; send.gain.value = 0.2; g.gain.value = el ? el[0] : D.vol; g.connect(out); out.connect(air); air.connect(pan); air.connect(send);
      if (el) { const b = bed(eg, 1); b.connect(g); if (el[1]) TUNE[name] = k => b.playbackRate.setTargetAtTime(el[1](k), ctx.currentTime, 0.06); } else D.make(g);
      L = LOOPS[name] = { out, pan, send, air, bus: D.bus || (OWN_LOOP.has(name) ? 'own' : 'fx'), v: 0, p: 0, fc: 20000, on: false, el: !!el, wired: false, off: 0 };
    }
    if (v > L.v) { L.v = v; L.p = pn; L.fc = fc; }
  }
  const OWN_LOOP = new Set(['flame', 'chargehum', 'beam', 'engine']);
  function updateLoops() {
    const now = ctx.currentTime;
    for (const k in LOOPS) {
      const L = LOOPS[k], D = LOOP_DEF[k], on = L.v > 0.01;
      if (on && !L.on && D.start) play(D.start); else if (!on && L.on && D.stop) play(D.stop);
      if (on) {
        if (!L.wired) { L.wired = true; L.pan.connect(IN[L.bus]); L.send.connect(revIn); }
        L.off = now; PLACE[place].wetT = now;
        L.out.gain.setTargetAtTime(L.v, now, 0.03); L.pan.pan.setTargetAtTime(L.p, now, 0.05); L.air.frequency.setTargetAtTime(L.fc, now, 0.05);
      } else if (L.on) L.out.gain.setTargetAtTime(0, now, 0.08);
      else if (L.wired && now - L.off > 1.5) { L.wired = false; L.pan.disconnect(); L.send.disconnect(); } // silent loops cost nothing
      L.on = on; L.v = 0;
    }
  }
  /* Where a sound is, seen from the middle of the screen: { v volume, p pan, d distance, fc lowpass of the air on the way }, or null when it is out of range.
     Full volume within `near`, gone at `far`. On screen the pan follows the picture; off screen it turns into the real direction, and sounds below the
     screen (behind the listener) are a little darker. Works the same in the tilted view, where a screen shows more ground north to south. */
  function spatial(x, y, far, near) {
    if (typeof G === 'undefined' || !G.cam) return { v: 1, p: 0, d: 0, fc: 20000 };
    const dx = x - G.cam.x, dy = y - G.cam.y, d = Math.hypot(dx, dy); far = far || 1900; near = near || 260;
    const k = d <= near ? 0 : (d - near) / (far - near), v = k >= 1 ? 0 : (1 - k) * (1 - k) / (1 + 1.5 * k);
    if (!(v >= 0.012)) return null;
    const s = typeof SCALE !== 'undefined' && SCALE, hw = s ? VW / 2 / s : 500, hh = s ? VH / 2 / s / V25.KY : 300;
    const off = clamp((Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh) - 1) * 1.6, 0, 1), on = clamp(dx / hw, -1, 1) * .7;
    let fc = d < 320 ? 20000 : Math.max(420, 18000 * Math.exp(-(d - 320) / 900)); if (off && dy > 0) fc *= 1 - .3 * off * dy / d;
    return { v, p: off ? lerp(on, .95 * dx / d, off) : on, d, fc };
  }
  /* muffle: sweep the lowpass down and back (big explosions); low health keeps it at 2200 Hz. With x, y a blast far away does nothing and a near one
     less; blasts in quick succession (a barrage) muffle less each time, so the fight stays readable. */
  function muffle(sec, x, y) {
    if (!ctx) return; const t = ctx.currentTime, f = lp.frequency; let lo = 600;
    if (x != null) { const d = Math.hypot(x - G.cam.x, y - G.cam.y); if (d > 650) return; lo += d * 4; }
    if (t < muffleT) lo *= 2.5; muffleT = t + 2; if (lo > 5000 || f.value < lo) return;
    f.cancelScheduledValues(t); f.setValueAtTime(Math.max(600, f.value), t); f.exponentialRampToValueAtTime(lo, t + 0.05); f.exponentialRampToValueAtTime(20000, t + sec);
    muffleUntil = t + sec;
  }
  /* music: a low drone always; a pulsing 110 Hz rhythm with a tom each bar when the fight is on; a rising line during extraction */
  const ARP = [220, 261.6, 329.6, 392, 440, 392, 329.6, 261.6];
  // Hidden documents may stop receiving animation frames immediately.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && ctx) update(0, false, false, 0, false, { live: false });
  });
  function update(dt, fight, extract, extractProg, lowHP, mood) {
    mood = mood || {};
    if (!ctx) return;
    const now = ctx.currentTime;
    const stopped = G.state === 'pause' || document.hidden;
    if (stopped && !paused) resetField();
    paused = stopped;
    scoreOn = paused && !document.hidden && !!MOD.music && guard(MOD.music, dt, { paused: true }, now) !== false; // the pause screen keeps the score, muffled (01c)
    applyVol(false);
    if (paused && ambBed) ambBed.g.gain.setTargetAtTime(0, now, .02);
    if (paused) return;
    updateLoops();
    if (now > muffleUntil) { const f = lowHP ? 2200 : 20000; if (Math.abs(lp.frequency.value - f) > 40) lp.frequency.setTargetAtTime(f, now, 0.3); }
    for (const f of HOOKS) guard(f, dt, mood, now);
    if (!MOD.ambience || guard(MOD.ambience, dt, mood, now) === false) synthAmbience(mood, now); else if (ambBed) ambBed.g.gain.setTargetAtTime(0, now, .5);
    if (!MOD.music || guard(MOD.music, dt, { fight, extract, extractProg, lowHP, mood, ducked: now < muffleUntil }, now) === false) synthMusic(dt, fight, extract, extractProg, mood, now); else if (mus) mus.g.gain.setTargetAtTime(0, now, .5);
  }
  function synthAmbience(mood, now) {
    { // ambient bed per biome: wet hiss and clicks (hive), low wind (ash), gusting wind (frost), and a nest throb that gets louder as you near a hive
      if (!ambBed) { const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; const g = ctx.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(amb); src.start(); ambBed = { f, g }; }
      const b = { hive: [1900, 0.7, 0.012], ash: [260, 0.6, 0.05], frost: [850, 0.5, 0.035] }[mood.biome], on = !!b && mood.live;
      if (b) { ambBed.f.frequency.setTargetAtTime(b[0] * (1 + 0.25 * Math.sin(now * 0.37)), now, 0.5); ambBed.f.Q.value = b[1]; }
      ambBed.g.gain.setTargetAtTime(on ? b[2] * (0.65 + 0.35 * Math.sin(now * 0.23 + 1)) * (mood.biome === 'frost' ? 0.6 + 0.6 * Math.max(0, Math.sin(now * 0.31)) : 1) : 0, now, 0.8);
      if (on && mood.biome === 'ash' && now > nextClick) { // blown grit
        nextClick = now + 5 + Math.random() * 6; hiss(.45, .045, 4500, 1.4, .4, 0, 'highpass', sfx, .13);
      }
      if (on && mood.biome === 'frost' && now > nextClick) { // dry ice fracture
        nextClick = now + 5 + Math.random() * 9; hiss(.16, .12, 1650, 2.6, .15, 0, 'bandpass', sfx);
      }
      if (on && mood.biome === 'hive' && now > nextClick) { nextClick = now + 3 + Math.random() * 6; for (let i = 0; i < 3; i++) hiss(0.02, 0.025, 3000 + Math.random() * 1500, 8, 1, i * 0.06 + Math.random() * 0.05, 'bandpass'); }
      if (on && mood.nest != null && mood.nest < 750 && now > nextThrob) { nextThrob = now + 1.15; tone(52, 0.3, 'sine', 0.22 * (1 - mood.nest / 750), 0.6); } // nearer = louder
    }
  }
  /* the generated score: plays until the recorded stems are decoded (01c-music.js) */
  function synthMusic(dt, fight, extract, extractProg, mood, now) {
    if (!mus) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(musBus);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; f.connect(g);
      for (const fr of [55, 55.6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); }
      mus = { g, next: now + 0.1, step: 0, rhythm: 0, ext: 0, ten: 0, boss: 0, fin: 0 };
    }
    mus.g.gain.setTargetAtTime((now < muffleUntil ? 0.03 : 0.06) * (mus.boss > 0.03 ? 1 - 0.9 * (mus.hush || 0) : 1), now, now < muffleUntil ? 0.05 : 0.5); // the music ducks under big blasts
    mus.ten += ((mood.tension || 0) - mus.ten) * Math.min(1, dt * 0.7); // stealth: a bug is getting suspicious
    mus.boss += ((mood.boss ? 1 : 0) - mus.boss) * Math.min(1, dt * 0.6); // a Cantor or Bile Titan is near
    mus.fin += ((mood.final ? 1 : 0) - mus.fin) * Math.min(1, dt * 2); // the last seconds of the extraction countdown
    mus.rhythm += ((fight ? 1 : 0) - mus.rhythm) * Math.min(1, dt * 0.8);
    mus.ext += ((extract ? 1 : 0) - mus.ext) * Math.min(1, dt * 0.5);
    if (mus.next < now) mus.next = now + 0.05;
    while (mus.next < now + 0.12) {
      const d = mus.next - now, st = mus.step;
      if (mus.rhythm > 0.03) {
        tone(110, 0.12, 'sawtooth', 0.045 * mus.rhythm, 0.7, d, musBus);
        if (st % 8 === 0) tone(130, 0.3, 'sine', 0.25 * mus.rhythm, 0.45, d, musBus);
      }
      if (mus.ten > 0.03 && !(mus.boss > 0.2)) { // tension: a cold, slightly sour pair of notes every two seconds
        if (st % 8 === 0) tone(698, 1.2, 'sine', 0.05 * mus.ten, 0.985, d, musBus);
        if (st % 8 === 2) tone(740, 1.0, 'sine', 0.04 * mus.ten, 0.985, d, musBus);
      }
      if (mus.boss > 0.03 && !(BX.music && BX.music(mus, d, st, musBus))) { // boss (01c-boss-audio plays the colossus fights): a driving low pulse and a heavy hit on the bar
        tone(82, 0.2, 'sawtooth', 0.07 * mus.boss, 0.8, d, musBus);
        if (st % 4 === 2) tone(165, 0.12, 'square', 0.03 * mus.boss, 0.7, d, musBus);
        if (st % 8 === 0) tone(65, 0.5, 'sine', 0.3 * mus.boss, 0.4, d, musBus);
      }
      if (mus.fin > 0.03 && st % 2 === 0) tone(1000 + 600 * (1 - Math.max(0, mood.left || 0) / 10), 0.05, 'square', 0.05 * mus.fin, 1, d, musBus); // countdown ticks climb
      if (mus.ext > 0.03 && st % 2 === 0) tone(ARP[(st / 2) % 8] * Math.pow(2, (extractProg || 0) * 0.5), 0.22, 'triangle', 0.05 * mus.ext, 1, d, musBus);
      mus.next += 0.25; mus.step++;
    }
  }
  function play(name, arg, x, y) {
    if (!ctx || !SAVE.sound || !(S[name] || X[name])) return;
    const now = ctx.currentTime, I = info(name), st = MIX.stats;
    let v = 1, pn = 0, d = 0, fc = 20000;
    if (x != null) { const r = spatial(x, y, I.far, I.near); if (!r) return; v = r.v; pn = r.p; d = r.d; fc = r.fc; }
    const L = last[name];
    if (L && now - L.t0 < (GAP[name] || 0.035) && v <= L.v * 1.6) { // the same sound again at once: one voice, a little louder. A much nearer one still starts
      if (x != null && L.joined < 3 && now - L.t0 < .06 && L.end > now && !L.lag) { L.joined++; L.v = Math.min(1.3, Math.hypot(L.v, v * .5)); L.ch.g.gain.setTargetAtTime(L.v * L.gain, now, .004); }
      st.merged++; return;
    }
    if (d > 240 && I.prio < 3 && MIX.occlude) { const k = MIX.occlude(x, y, d, now); if (k) { v *= 1 - .35 * k; fc *= 1 - .75 * k; } }
    // room for it? within its family first, then overall; the least important voice makes way, or the new one is dropped
    let n = 0, a = null, b = null, as = 1e9, bs = 1e9;
    for (let i = VO.length - 1; i >= 0; i--) {
      const o = VO[i]; if (o.end < now) { finish(i); continue; }
      const w = worth(o, now); if (o.fam === I.fam) { n++; if (w < as) { as = w; a = o; } } if (w < bs) { bs = w; b = o; }
    }
    const w = I.prio + .8 * v, tight = n >= I.cap ? a : VO.length >= MIX.max ? b : null;
    if (tight) { if (I.prio < 3 && (tight === a ? as : bs) > w) { st.dropped++; return; } steal(tight, now); }
    const far = fc < 16000, ch = chain(I.bus, far), gain = I.gain * (I.prio < 2 ? 1 / (1 + .09 * n) : 1); // a crowd of small sounds gets quieter one by one
    const lag = I.big && d > 900 ? Math.min(.9, (d - 900) / 3000) : 0; // far blasts roll in late
    const g = ch.g.gain; g.cancelScheduledValues(0);
    if (d > 700) { g.setValueAtTime(v * gain * .2, now + lag); g.linearRampToValueAtTime(v * gain, now + lag + Math.min(.05, (d - 600) / 24000)); } else g.setValueAtTime(v * gain, now); // and lose their edge
    ch.pan.pan.value = pn; ch.send.gain.value = x == null ? .1 : .1 + .75 * Math.min(1, d / 1800); if (far) ch.air.frequency.value = fc; PLACE[place].wetT = now;
    const o = { name, fam: I.fam, prio: I.prio, v, gain, d, t0: now, end: 0, ch, srcs: [], joined: 0, lag, own: false }, out0 = OUT, cur0 = CUR, lag0 = LAG;
    VO.push(o); last[name] = o; OUT = ch.g; CUR = o; LAG = lag;
    try { if (X[name] && X[name](arg, x, y) !== false) return; if (!elPlay(name, arg) && (!K[name] || K[name](arg) === false)) S[name](arg); }
    catch (e) { if (window.__auDebug) console.warn('sound ' + name + ':', e.message); }
    finally {
      OUT = out0; CUR = cur0; LAG = lag0;
      if (o.own) o.end = Math.max(o.end + .3, now + (o.srcs.length ? 0 : 2)); // connected something of its own: keep its nodes out of the pool
      if (o.end) { st.started++; if (VO.length > st.peak) st.peak = VO.length; for (const f of MIX.starts) guard(f, o, I, now); }
      else { const i = VO.indexOf(o); if (i >= 0) finish(i); } // it chose to stay silent
    }
  }
  /* for other sound files (01c-boss-audio): the synth helpers and the tables; fn may return { music } */
  const BX = { music: null };
  function ext(fn) { Object.assign(BX, fn({ S, K, ELARG, GAP, LOOP_DEF, TUNE, priority, tone, hiss, thump, clank, click, pops, grit, src, lfo, crackle, smp, has, dest, get ctx() { return ctx; }, get noise() { return noise; } }) || {}); }
  /* ---- extension API for the files that load after this one (01c music, 01d ambience, 01e mix, 01f sounds) ----
     AU.bank({ group: ['file', ...] })   add sample groups (files in sounds/, no extension); play them with kit.smp(group, vol, rate, delay, off, dur, out)
     AU.def({ name(arg, x, y) {...} })   add or replace a sound. Inside it, everything lands in the right positional output. Return false to fall
                                         through to the version below (an earlier def, then ElevenLabs, the K samples, the synth)
     AU.loopDef({ name: { group, vol, rate(k) } })  add or replace a looped bed for AU.loop(name, vol, x, y); rate maps AU.tune(name, k)
     AU.gap({ name: seconds })           shortest time between two plays of a sound (default 0.035)
     AU.alert(...names)                  sounds that bypass the muffle and duck the rest
     AU.family({ name: 'hit' })          which group a sound shares its voice limit, bus and defaults with (01e-mix.js): gun, kit, self, warn, ui, blast, air, strat,
                                         ally, foegun, call, mark, hit, die, step, voice, world, misc. Unlisted names are sorted by their name, so 'titandie' lands in die
     AU.range({ name: units })           how far a sound carries (it is gone there; full volume within 260). AU.prio({ name: 0..3 }): 3 is never dropped
     AU.gain({ name: x })                trim on top of the level a sound sets itself
     AU.mix                              duck(bus, to, hold, release, attack), place(name, seconds), onStart(fn(voice, info, now)), stats, voices, families
                                         a sound that builds its own nodes takes them to kit.out; layers made with kit.smp/tone/hiss are tracked and can be cut short
     AU.hook(fn(dt, mood, now))          runs every unpaused frame (menus too, then mood.live is false); AU.onReset(fn) on a new mission and on pause
     AU.mod.music / AU.mod.ambience      take over the score / the ambience; return false to let the synth fallback play. The score also runs on the pause screen, with { paused: true } */
  const bank = o => { for (const g in o) { BANK[g] = o[g]; delete SMP[g]; } if (loading) loadGroups(Object.keys(o)); };
  const def = o => { for (const n in o) { const under = X[n], fn = o[n]; X[n] = under ? (...a) => fn(...a) === false ? under(...a) : undefined : fn; } };
  const loopDef = o => { for (const n in o) { const d = o[n]; LOOP_DEF[n] = Object.assign({}, LOOP_DEF[n], { group: d.group, vol: d.vol }, d.range && { range: d.range }, d.bus && { bus: d.bus }); ELLOOP[n] = [d.vol == null ? 0.4 : d.vol, d.rate]; } };
  const kit = { smp, tone, hiss, grit, has, fetchBuf, spatial, thump, click, clank, SMP, BANK, LOOPS,
    get out() { if (CUR) CUR.own = true; return OUT; }, get sfx() { return sfx; }, get shots() { return shots; }, get alerts() { return warnings; }, get wet() { return wet; }, get amb() { return amb; }, get music() { return musBus; }, get master() { return master; }, get paused() { return paused; } };
  Object.defineProperties(MIX, { where: { get: () => place }, buses: { get: () => IN }, ducks: { get: () => DUCK }, limiter: { get: () => limiter }, tone: { get: () => revOut }, verb: { get: () => revIn.gain } });
  return { ext, bank, def, loopDef, kit, mod: MOD, gap: o => Object.assign(GAP, o), alert: (...n) => n.forEach(x => { priority.add(x); delete INFO[x]; }),
    family: o => retable('fam', o), range: o => retable('range', o), prio: o => retable('prio', o), gain: o => retable('gain', o),
    mix: Object.assign(MIX, { table: retable, duck, place: setPlace, onStart: f => MIX.starts.push(f), info, voices: VO, families: FAMS, spatial, LEVEL }), hook: f => HOOKS.push(f), onReset: f => RESETS.push(f),
    init, resetField, play, loop, tune, muffle, update, applyVol, names: () => [...new Set(Object.keys(S).concat(Object.keys(X)))], loaded: () => Object.keys(SMP).length + '/' + Object.keys(BANK).length, get ctx() { return ctx; } };
})();
