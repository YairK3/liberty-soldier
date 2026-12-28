/* ===================== the sounds of the boss fights, and their music =====================
   Synthesised with the helpers of 01a-audio (AU.ext hands them over). AU.play(name, arg, x, y):
     bosswarn(sec)   a danger zone was marked: beats that climb and close up until it hits (the marks file plays it by itself)
     bosswave        a shock ring starts to roll                     undertow(sec)   the ground is pulled down (2.5 s)
     mawsnap         the Diapason's jaws                              song(n)         one beat of its song, n = 0, 1, 2 (each a little higher)
     bodyslam(sec)   the whistle of the falling body, then the blow; sec = when it lands (0.7), 0 = only the blow
     platecrack      a plate or weak spot breaks open                 bossstagger     it goes down: your moment
     horn            the factory's horn                               stomp           a machine foot, hard
     auditcharge(sec) the beam charges (1.2 s)                        finalnotice     one shell out of a chimney
     legbreak        a leg gives way                                  overload        the furnace siren
     bossphase(n)    a new phase: roar and brass                      bossdeath       the end of it
     harpoon         the Marshal's harpoon leaves its gun               crashstun       a big charge ends in a rock
     cantorsing(n)   the Cantor sings, n = 0, 1, 2                    shieldhit(1), shieldbreak(1)   the Marshal's shield (no number: the soldier's own, as before)
     thumper         one beat of a Warden thumper                     tankburst       a coolant tank goes
   AU.loop('auditbeam', vol, x, y) and AU.loop('thumper', vol, x, y): every frame while they run. AU.tune('auditbeam', 0..1) = how hot.
   Music: with a colossus or mini-boss near, a layer per phase (heartbeat and low pulse, then a driving line, then double time with choir or anvils);
   it drops to one held note while the boss is staggered and to nothing when it dies. */
AU.ext(A => {
  const { S, K, ELARG, GAP, LOOP_DEF, TUNE, priority, tone, thump, clank, click, pops, grit, src, lfo, crackle, dest } = A, now = () => A.ctx.currentTime;
  function hiss(dur, vol, freq, q, slide, delay, type, out, att) { // 01a's, but looped: these run longer than its second of noise
    const t0 = now() + (delay || 0), s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain(); s.buffer = A.noise; s.loop = true;
    f.type = type || 'lowpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(freq, t0); if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t0 + dur);
    if (att) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + att); } else g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(f); f.connect(g); g.connect(dest(out)); s.start(t0, Math.random() * 0.9); s.stop(t0 + dur + 0.02);
  }
  /* a voice of a choir: three detuned saws through two vowel formants, with a slow swell */
  function choir(f, dur, vol, delay, to, out, vow) {
    const t0 = now() + (delay || 0), g = A.ctx.createGain(), D = dest(out); vow = vow || [[640, 9, 1], [1080, 11, 0.55], [2500, 12, 0.18]];
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.28); g.gain.setValueAtTime(vol, t0 + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); g.connect(D);
    const mix = A.ctx.createGain(); mix.gain.value = 0.5;
    for (const [ff, q, v] of vow) { const b = A.ctx.createBiquadFilter(), bg = A.ctx.createGain(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; bg.gain.value = v * 5; mix.connect(b); b.connect(bg); bg.connect(g); }
    const low = A.ctx.createBiquadFilter(), lg = A.ctx.createGain(); low.type = 'lowpass'; low.frequency.value = Math.min(900, f * 1.6); lg.gain.value = 0.5; mix.connect(low); low.connect(lg); lg.connect(g);
    const vib = A.ctx.createOscillator(), vg = A.ctx.createGain(); vib.frequency.value = 4.6; vg.gain.value = f * 0.007; vib.connect(vg); vib.start(t0); vib.stop(t0 + dur + 0.05);
    for (const d of [0.993, 1, 1.008]) { const o = A.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * d, t0); if (to) o.frequency.linearRampToValueAtTime(f * d * to, t0 + dur); vg.connect(o.frequency); o.connect(mix); o.start(t0); o.stop(t0 + dur + 0.05); }
  }
  /* a big animal: noise and saws rattled by a fast flutter */
  function beast(f, dur, vol, slide, delay) {
    const t0 = now() + (delay || 0), tr = A.ctx.createGain(), l = A.ctx.createOscillator(), lg = A.ctx.createGain(); tr.gain.value = 0.62; l.type = 'sawtooth'; l.frequency.setValueAtTime(31, t0); l.frequency.linearRampToValueAtTime(17, t0 + dur); lg.gain.value = 0.38; l.connect(lg); lg.connect(tr.gain); l.start(t0); l.stop(t0 + dur + 0.05); tr.connect(dest());
    const gr = A.ctx.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.6); gr.curve = cv; gr.connect(tr);
    for (const [m, v] of [[1, 1], [1.49, 0.6], [2.02, 0.45]]) tone(f * m, dur, 'sawtooth', vol * v * 0.5, slide, delay, gr, 0.09);
    hiss(dur, vol * 0.9, 520, 1.6, 0.4, delay, 'bandpass', gr, 0.07); hiss(dur * 0.8, vol * 0.35, 1500, 2.2, 0.45, delay, 'bandpass', gr, 0.12);
  }
  const quake = (dur, vol, delay) => { hiss(dur, vol, 150, 0.8, 0.4, delay, 'lowpass'); tone(41, dur * 0.8, 'sine', vol * 0.9, 0.6, delay); };

  Object.assign(S, {
    bosswarn(T) { // beats close up and climb; the last one lands as it hits
      T = Math.min(4, Math.max(0.35, T || 1)); let t = 0, step = Math.min(0.34, T * 0.3);
      while (t < T - 0.03) { const k = t / T, f = 330 * Math.pow(2, k * 1.25), v = 0.1 + 0.1 * k; tone(f, 0.075, 'triangle', v, 1, t, null, 0.004); tone(f * 1.5, 0.05, 'square', v * 0.22, 1, t); t += step; step = Math.max(0.062, step * 0.84); }
      tone(82, T, 'sawtooth', 0.045, 2.1, 0, null, T * 0.9);
    },
    bosswave() { tone(64, 0.7, 'sine', 0.55, 0.5); hiss(1.5, 0.42, 240, 0.9, 4.5, 0, 'bandpass', null, 0.12); hiss(1.3, 0.16, 1500, 1, 2, 0.05, 'bandpass', null, 0.3); pops(6, 1, 700, 0.07, 0.1); },
    undertow(T) { // stone grinding on stone, sinking
      T = T || 2.5; const g = A.ctx.createGain(), l = A.ctx.createOscillator(), lg = A.ctx.createGain(), t0 = now(); g.gain.value = 0.7; lg.gain.value = 0.3; l.type = 'triangle'; l.frequency.setValueAtTime(5, t0); l.frequency.linearRampToValueAtTime(13, t0 + T); l.connect(lg); lg.connect(g.gain); l.start(t0); l.stop(t0 + T + 0.1); g.connect(dest());
      tone(74, T, 'sawtooth', 0.1, 0.42, 0, g, T * 0.5); tone(49, T, 'sine', 0.3, 0.55, 0, g, T * 0.6); hiss(T, 0.38, 210, 2.4, 0.45, 0, 'bandpass', g, T * 0.55); hiss(T, 0.12, 900, 3, 0.35, 0, 'bandpass', g, T * 0.7);
      for (let i = 0; i < 9; i++) hiss(0.09, 0.14, rand(260, 620), 3, 0.5, Math.pow(Math.random(), 0.6) * T * 0.92, 'bandpass', grit(2));
    },
    mawsnap() { // jaws like a gate slamming: a rush of air, bone on bone, the ground under it
      hiss(0.12, 0.4, 500, 1.2, 5, 0, 'bandpass', null, 0.1); hiss(0.05, 0.9, 1500, 0.9, 0.4, 0.11, 'bandpass', grit(4)); tone(96, 0.24, 'triangle', 0.55, 0.45, 0.11); tone(47, 0.6, 'sine', 0.75, 0.55, 0.11); clank(210, 0.13, 0.115); clank(163, 0.1, 0.17); beast(66, 0.7, 0.32, 0.6, 0.14);
    },
    song(n) { // a fifth and a sour second over a low hum; each beat a step higher
      const f = [146.8, 164.8, 174.6][(n | 0) % 3]; choir(f, 1.25, 0.2, 0, 1.012); choir(f * 1.498, 1.2, 0.12, 0.03, 1.01); choir(f * 2.12, 1, 0.05, 0.06, 0.985); tone(f / 2, 1.2, 'sine', 0.3, 0.98, 0, null, 0.12); thump(52, 0.55, 0.5);
    },
    bodyslam(T) { // 860 units of worm come down
      T = T == null ? 0.7 : +T; if (T > 0.05) { hiss(T, 0.35, 260, 1.1, 5, 0, 'bandpass', null, T * 0.85); tone(430, T, 'sine', 0.09, 0.38, 0, null, T * 0.5); }
      hiss(0.09, 0.85, 1500, 1, 0.4, T, 'lowpass', grit(4)); tone(50, 1.1, 'sine', 0.85, 0.42, T); tone(88, 0.3, 'triangle', 0.4, 0.45, T); hiss(1.5, 0.6, 420, 0.8, 0.12, T, 'lowpass'); pops(9, 1.1, 800, 0.08, T + 0.08); clank(140, 0.08, T + 0.02);
    },
    platecrack() { hiss(0.03, 0.8, 3600, 0.9, 0.6, 0, 'bandpass', grit(3)); hiss(0.05, 0.5, 2100, 1.4, 0.5, 0.06, 'bandpass', grit(3)); tone(210, 0.16, 'triangle', 0.35, 0.4); hiss(0.4, 0.26, 1300, 2, 0.25, 0.05, 'bandpass'); for (let i = 0; i < 6; i++) hiss(0.03, 0.16, rand(1800, 4200), 5, 0.8, 0.12 + i * 0.05 + Math.random() * 0.03, 'bandpass'); tone(74, 0.35, 'sine', 0.4, 0.5); },
    bossstagger() { // it goes down: a falling groan, then a bright open chord that says go
      tone(150, 0.9, 'sawtooth', 0.13, 0.3); quake(1, 0.4, 0.05); clank(170, 0.09, 0.06); [293.7, 440, 587.3, 880].forEach((f, i) => { tone(f, 0.75, 'triangle', 0.13, 1, 0.14 + i * 0.055); tone(f * 2.003, 0.4, 'sine', 0.04, 1, 0.14 + i * 0.055); });
    },
    horn() { // a ship's horn that has learned to hate you
      for (const [t, d] of [[0, 0.5], [0.62, 1.25]]) { const out = A.ctx.createGain(), f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 760; f.Q.value = 1.5; f.connect(out); out.gain.value = 1; out.connect(dest()); for (const [q, v] of [[73.4, 0.26], [73.9, 0.26], [110.3, 0.17], [146.4, 0.12], [155.6, 0.07]]) tone(q, d, 'sawtooth', v, 0.97, t, f, 0.05); hiss(d, 0.09, 500, 1, 0.8, t, 'bandpass', null, 0.05); }
    },
    stomp() { hiss(0.05, 0.75, 1500, 1, 0.4, 0, 'lowpass', grit(4)); tone(46, 0.85, 'sine', 0.85, 0.45); clank(118, 0.24); clank(263, 0.1, 0.03); hiss(0.8, 0.45, 420, 0.8, 0.14, 0.01); hiss(0.5, 0.12, 3200, 1, 0.4, 0.12, 'highpass'); },
    auditcharge(T) { // the furnace draws breath: a rising whine, clicks closing up
      T = T || 1.2; tone(95, T, 'sawtooth', 0.1, 6.5, 0, null, T * 0.9); tone(190.6, T, 'square', 0.03, 6.5, 0, null, T * 0.9); hiss(T, 0.2, 500, 3, 7, 0, 'bandpass', null, T * 0.9); for (let i = 0; i < 9; i++) click(1200 + i * 130, 0.07, T * (1 - Math.pow(1 - i / 9, 1.7))); tone(52, T, 'sine', 0.2, 1.4, 0, null, T * 0.7);
    },
    finalnotice() { tone(78, 0.4, 'sine', 0.75, 0.42); hiss(0.1, 0.55, 900, 1, 0.35, 0, 'lowpass', grit(3)); hiss(0.45, 0.26, 330, 4, 0.55, 0.01, 'bandpass'); clank(196, 0.09, 0.02); hiss(0.8, 0.09, 2400, 2, 1.8, 0.06, 'bandpass', null, 0.3); }, // a chimney coughs a shell
    legbreak() { // steel giving way in three bites, then the weight
      for (let i = 0; i < 3; i++) { const t = i * 0.13; hiss(0.04, 0.5 + i * 0.12, 2600 - i * 500, 1, 0.5, t, 'bandpass', grit(4)); clank(330 - i * 72, 0.16, t); } tone(420, 0.8, 'sawtooth', 0.08, 0.22, 0.1); hiss(0.7, 0.2, 1500, 7, 0.35, 0.1, 'bandpass'); hiss(0.08, 0.7, 1300, 1, 0.4, 0.62, 'lowpass', grit(4)); tone(44, 1, 'sine', 0.8, 0.45, 0.62); clank(104, 0.2, 0.62); hiss(1, 0.4, 480, 0.8, 0.15, 0.63);
    },
    overload() { for (let i = 0; i < 3; i++) { const t = i * 0.52; tone(270, 0.46, 'sawtooth', 0.13, 2.05, t, null, 0.04); tone(272.6, 0.46, 'square', 0.05, 2.05, t, null, 0.04); } tone(55, 1.6, 'sawtooth', 0.1, 1.9, 0, null, 1.2); hiss(1.6, 0.2, 700, 1, 4, 0, 'bandpass', null, 1.3); },
    bossphase(n) { // it has had enough
      beast(74, 1.5, 0.6, 0.5); beast(112, 1.1, 0.26, 0.62, 0.12); quake(1.6, 0.5); const f = n === 3 ? 77.8 : 73.4; for (const [m, v] of [[1, 0.11], [1.5, 0.07], [2.12, 0.05]]) tone(f * m, 1.5, 'sawtooth', v, 0.98, 0.1, null, 0.18); if (n === 3) choir(311, 1.3, 0.07, 0.25, 0.94);
    },
    bossdeath() { // a last cry that runs out of air, blows inside the body, then silence and one low bell
      beast(98, 2.2, 0.55, 0.28); choir(220, 2.3, 0.1, 0.1, 0.5); hiss(0.08, 0.7, 1500, 1, 0.4, 0, 'lowpass', grit(4)); tone(48, 1.4, 'sine', 0.75, 0.45); pops(12, 1.8, 700, 0.12, 0.3); quake(2, 0.36, 1.5); tone(43, 1.6, 'sine', 0.45, 0.6, 1.95); [146.8, 220, 293.7].forEach(f => tone(f, 2.4, 'sine', 0.06, 0.995, 2.15, null, 0.02));
    },
    thumper() { tone(62, 0.42, 'sine', 0.85, 0.5); tone(124, 0.1, 'triangle', 0.3, 0.5); hiss(0.05, 0.4, 900, 1, 0.4, 0, 'lowpass', grit(3)); clank(236, 0.06, 0.03); hiss(0.3, 0.1, 2600, 1.2, 0.4, 0.14, 'highpass', null, 0.03); }, // the ram falls, the piston sighs
    tankburst() { hiss(0.05, 0.8, 2600, 0.9, 0.5, 0, 'bandpass', grit(4)); clank(305, 0.22); clank(188, 0.14, 0.05); tone(84, 0.4, 'sine', 0.5, 0.45); hiss(1.9, 0.42, 5200, 0.8, 0.35, 0.02, 'highpass', null, 0.04); hiss(1.3, 0.3, 1500, 1, 0.3, 0.02, 'bandpass'); for (let i = 0; i < 8; i++) tone(rand(1700, 3900), 0.16, 'sine', 0.03, 0.75, 0.25 + i * 0.11); }, // cold gas, and the ice it leaves
    harpoon() { // a gas gun, then a long cable singing out behind the bolt
      hiss(0.05, 0.85, 1900, 0.9, 0.4, 0, 'bandpass', grit(4)); tone(72, 0.35, 'sine', 0.6, 0.45); clank(268, 0.14, 0.01); hiss(0.55, 0.2, 2600, 5, 0.45, 0.04, 'bandpass', null, 0.04); for (let i = 0; i < 11; i++) hiss(0.022, 0.13, 3300 - i * 130, 6, 0.8, 0.06 + i * 0.038, 'bandpass'); tone(1260, 0.5, 'triangle', 0.035, 0.5, 0.05);
    },
    crashstun() { // rock and bone; stones roll off; a dazed groan
      hiss(0.08, 0.9, 1400, 1, 0.35, 0, 'lowpass', grit(4)); tone(54, 0.8, 'sine', 0.8, 0.42); tone(140, 0.16, 'triangle', 0.4, 0.4); hiss(0.7, 0.4, 520, 0.8, 0.2, 0.02); pops(8, 0.9, 1100, 0.09, 0.1); beast(58, 0.9, 0.16, 0.55, 0.28);
    },
    cantorsing(n) { // thinner and higher than the Diapason: one throat that splits in two
      const f = [220, 246.9, 261.6][(n | 0) % 3], ee = [[420, 8, 1], [1900, 12, 0.5], [2700, 12, 0.3]]; choir(f, 1.35, 0.15, 0, 0.97, null, ee); choir(f, 1.3, 0.12, 0.05, 1.19, null, ee); choir(f / 2, 1.3, 0.1, 0, 0.985); tone(f * 4.02, 0.9, 'sine', 0.025, 1.04, 0.15, null, 0.3); hiss(1.2, 0.07, 1700, 2, 1.4, 0.05, 'bandpass', null, 0.5);
    },
    auditbeam() { hiss(0.1, 0.6, 3200, 1, 0.5, 0, 'bandpass', grit(4)); tone(640, 0.5, 'sawtooth', 0.12, 0.25); tone(58, 0.7, 'sine', 0.6, 0.6); }, // the beam strikes; the loop carries it on
  });
  /* shieldhit and shieldbreak belong to the soldier's shield; with an argument they are a boss's: thick plate under a charged field */
  const own = { shieldhit() { clank(rand(380, 440), 0.13); tone(rand(150, 175), 0.14, 'triangle', 0.24, 0.6); hiss(0.05, 0.3, 2900, 1.5, 0.6, 0, 'bandpass', grit(2)); tone(1480, 0.22, 'sine', 0.05, 0.85); },
    shieldbreak() { hiss(0.06, 0.8, 2600, 0.9, 0.5, 0, 'bandpass', grit(4)); clank(330, 0.22); clank(214, 0.18, 0.09); clank(142, 0.15, 0.2); for (let i = 0; i < 9; i++) tone(rand(1300, 3900), 0.28, 'triangle', 0.045, 0.7, 0.02 + i * 0.03); tone(320, 0.7, 'sawtooth', 0.1, 0.16, 0.02); tone(58, 0.8, 'sine', 0.65, 0.5); hiss(0.7, 0.2, 5200, 1, 0.25, 0.04, 'highpass'); } };
  for (const k in own) { const s0 = S[k], k0 = K[k]; ELARG.add(k); S[k] = v => v ? own[k]() : s0(v); if (k0) K[k] = v => v ? false : k0(v); }
  Object.assign(GAP, { harpoon: 0.1, crashstun: 0.25, cantorsing: 0.3, bosswarn: 0.28, bosswave: 0.25, undertow: 0.8, mawsnap: 0.25, song: 0.3, bodyslam: 0.5, platecrack: 0.12, bossstagger: 1, horn: 1.5, stomp: 0.15, auditcharge: 0.6, auditbeam: 0.4, finalnotice: 0.09, legbreak: 0.5, overload: 1.5, bossphase: 1.5, bossdeath: 2, thumper: 0.25, tankburst: 0.15 });
  for (const k of ['bosswarn', 'bossphase', 'horn', 'undertow', 'auditcharge', 'overload', 'harpoon']) priority.add(k); // heard through a muffled mix, and the music steps back for them

  LOOP_DEF.auditbeam = { make(g) { // a furnace door held open: a tearing roar over a mains hum, with sparks
    const c = A.ctx, n = src(true), b = c.createBiquadFilter(), n2 = src(true), l = c.createBiquadFilter(), lg = c.createGain(), f = c.createBiquadFilter(), fg = c.createGain(), os = [];
    b.type = 'bandpass'; b.frequency.value = 1300; b.Q.value = 0.9; n.connect(b); b.connect(g); lfo(b.frequency, 23, 260);
    l.type = 'lowpass'; l.frequency.value = 240; lg.gain.value = 1.5; n2.connect(l); l.connect(lg); lg.connect(g); lfo(lg.gain, 7, 0.4);
    f.type = 'lowpass'; f.frequency.value = 1100; fg.gain.value = 0.5; f.connect(fg); fg.connect(g); lfo(fg.gain, 17, 0.2);
    for (const fr of [58, 58.7, 116.4, 233]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); os.push([o, fr]); }
    const k = crackle(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200; k.connect(hp); hp.connect(g);
    TUNE.auditbeam = v => { const t = c.currentTime; for (const [o, fr] of os) o.frequency.setTargetAtTime(fr * (1 + v * 0.35), t, 0.08); b.frequency.setTargetAtTime(1300 + v * 1100, t, 0.08); };
  }, start: 'auditbeam', vol: 0.36 };
  LOOP_DEF.thumper = { make(g) { // a beat every 0.9 s, rendered once
    const sr = A.ctx.sampleRate, n = (sr * 0.9) | 0, buf = A.ctx.createBuffer(1, n, sr), d = buf.getChannelData(0); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (34 + 44 * Math.exp(-t * 11)) / sr; d[i] = Math.sin(ph) * Math.exp(-t * 7) * Math.min(1, t * 400) + (Math.random() * 2 - 1) * (0.45 * Math.exp(-t * 70) + 0.05 * Math.exp(-Math.pow((t - 0.24) * 9, 2))) + 0.12 * Math.sin(TAU * 236 * t) * Math.exp(-t * 26); }
    const s = A.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(g); s.start(); }, vol: 0.75 };

  /* ---------- the music (steps of a quarter second, from 01a's update; returns true when it played the step) ---------- */
  const LINE = [73.4, 73.4, 87.3, 73.4, 77.8, 73.4, 110, 103.8], HIGH = [293.7, 311.1, 349.2, 311.1]; // D minor with a flat second
  let quiet = 0, deadT = -9;
  function boss() { // who the fight is with: the nearest colossus, else a mini-boss
    const L = G.colossi || []; let b = null; for (const B of L) { if (B.dead) { if (B.deadT < 5) deadT = G.t; } else if (B.awake) b = b || B; }
    const M = G.miniBoss; if (!b && M) { if (M.dead) { if (!(M.deadT > 5)) deadT = G.t; } else b = M; }
    return b;
  }
  function music(mus, d, st, bus) {
    const b = boss(), v = mus.boss, dead = G.t - deadT < 4 && G.t >= deadT;
    if (!b && !dead) { quiet = mus.hush = 0; return false; } // a Bile Titan or the like: 01a's own pulse
    const stag = dead || b.stag > 0; quiet += ((stag ? 1 : 0) - quiet) * (stag ? 0.75 : 0.45); mus.hush = quiet;
    if (stag) mus.rhythm *= 0.25; // the fight's drum stops too
    if (dead) return true;
    const k = v * (1 - quiet), ph = b.phaseT > 0 ? 1 : b.phase || 1, iron = b.kind === 'foundry' || b.kind === 'marshal', tn = (f, dur, ty, vol, sl, at, a) => { if (vol > 0.002) tone(f, dur, ty, vol, sl, d + (at || 0), bus, a); };
    if (quiet > 0.4 && st % 8 === 0) { tn(587.3, 2.1, 'sine', 0.035 * v, 1, 0, 0.5); tn(880, 1.9, 'sine', 0.02 * v, 1, 0.1, 0.6); } // one held breath
    if (k < 0.05) return true;
    if (st % 8 === 0) tn(62, 0.5, 'sine', 0.34 * k, 0.42); // the heart
    if (st % 8 === 1) tn(55, 0.36, 'sine', 0.2 * k, 0.45);
    if (ph === 1) { tn(st % 2 ? 73.4 : 36.7 * 2, 0.2, 'sawtooth', 0.055 * k, 0.8); if (st % 16 === 12) tn(155.6, 0.9, 'triangle', 0.05 * k, 0.94, 0, 0.2); return true; }
    const n = LINE[st % 8]; tn(n, 0.2, 'sawtooth', 0.075 * k, 0.85); tn(n * 2, 0.13, 'square', 0.022 * k, 0.8); tn(n, 0.1, 'sawtooth', 0.045 * k, 0.8, 0.125); // the line, with an off-beat
    if (st % 4 === 2) { if (iron) { tn(415, 0.16, 'triangle', 0.06 * k, 0.97); tn(1147, 0.1, 'triangle', 0.03 * k, 0.97); } else hiss(0.12, 0.09 * k, 1500, 1.4, 0.4, d, 'bandpass', bus); } // anvil, or a skin drum
    if (st % 8 === 4) tn(62, 0.32, 'sine', 0.24 * k, 0.42);
    if (ph < 3) return true;
    tn(n * 1.5, 0.1, 'sawtooth', 0.035 * k, 0.85, 0.125); hiss(0.035, 0.05 * k, 6500, 1.2, 0.8, d + (st % 2 ? 0 : 0.125), 'highpass', bus); if (st % 2) tn(58, 0.18, 'sine', 0.2 * k, 0.5, 0.125);
    if (st % 8 === 0) { const f = HIGH[(st >> 3) % 4]; if (iron) { tn(f / 2, 1.9, 'sawtooth', 0.03 * k, 0.99, 0, 0.3); tn(f * 0.75, 1.9, 'sawtooth', 0.02 * k, 0.99, 0, 0.3); } else { choir(f, 2, 0.045 * k, d, 0.99, bus); choir(f * 0.667, 2, 0.035 * k, d, 0.995, bus); } }
    return true;
  }
  return { music };
});
