// The adaptive score engine (js/01c-music.js): the intensity logic, then the engine with small generated sets, then the real sets on disk.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { game } from './harness.mjs';
const RATE = 44100;
function wav(hz, sec) { // a quiet mono sine, 16 bit
  const n = Math.round(sec * RATE), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.sin(i / RATE * hz * 6.28318) * 6000, 44 + i * 2);
  return b;
}
const g = await game({ freeze: true, missing: /\/_t\/broken-/ });
try {
  const { page } = g;
  // ---- pure logic
  const L = await page.evaluate(() => {
    const quiet = { n: 0, big: 0, hurt: 0, wave: false, boss: false, sus: 0, nest: null, patrol: false, call: false };
    const run = (st, s, sec, stop) => { let t = 0; while (t < sec) { musicStep(st, Object.assign({}, quiet, typeof s === 'function' ? s(t) : s), .125); t += .125; if (stop && stop(st)) break; } return t; };
    const fresh = () => ({ heat: 0, state: 0, low: 0, calm: 0 }), o = {};
    let st = fresh(); o.toFight = run(st, { n: 5 }, 5, s => s.state === 2); run(st, { n: 5 }, 5); o.fight = st.state;
    o.toHeavy = run(st, { n: 8, big: 2 }, 5, s => s.state === 3);
    o.fromHeavy = run(st, { n: 4 }, 30, s => s.state < 3); o.stillFight = st.state; o.toCalm = run(st, {}, 30, s => s.state === 0);
    st = fresh(); o.straggler = run(st, { n: 1 }, 5) && st.state; o.nest = (st = fresh(), run(st, { nest: 400 }, 5), st.state); o.sus = (st = fresh(), run(st, { sus: .6 }, 5), st.state);
    st = fresh(); let flips = 0, last = -1; run(st, t => ({ n: Math.floor(t / 2) % 2 ? 4 : 0 }), 60, s => { if (s.state !== last) { flips++; last = s.state; } }); o.flips = flips;
    st = fresh(); run(st, {}, 100); o.calm = st.calm; o.rest = [musicRest(10), musicRest(80), musicRest(130), musicRest(190)];
    return o;
  });
  assert.ok(L.toFight <= .6, 'a fight is recognised within 0.6 s: ' + L.toFight); assert.equal(L.fight, 2);
  assert.ok(L.toHeavy <= .8, 'heavies: ' + L.toHeavy); assert.ok(L.fromHeavy >= 6 && L.fromHeavy <= 12, 'heavy to fight: ' + L.fromHeavy); assert.equal(L.stillFight, 2);
  assert.ok(L.toCalm >= 8 && L.toCalm <= 15, 'fight to calm: ' + L.toCalm);
  assert.deepEqual([L.straggler, L.nest, L.sus], [1, 1, 1], 'one straggler, a nest or suspicion is tense');
  assert.ok(L.flips <= 3, 'a pulsing threat must not flap: ' + L.flips); assert.deepEqual(L.rest, [false, true, false, true]); assert.ok(L.calm > 99);

  // ---- the engine, with tiny sets: 240 bpm, 4 bars = 4 s
  let hz = 200;
  await g.context.route('**/sounds/music/_t/**', r => { const u = r.request().url(); return u.includes('broken') ? r.fulfill({ status: 404 }) : r.fulfill({ contentType: 'audio/wav', body: wav(hz += 20, u.includes('sting') ? 1 : u.includes('hit') ? .5 : 4) }); });
  const R = await page.evaluate(async () => {
    const o = {}, wait = ms => new Promise(r => setTimeout(r, ms)), warns = [], cw = console.warn; console.warn = (...a) => { warns.push(a.join(' ')); cw(...a); }; window.__auDebug = true;
    const until = async (f, sec) => { const t0 = performance.now(); while (performance.now() - t0 < sec * 1000) { if (f()) return (performance.now() - t0) / 1000; await wait(10); } return 99; };
    for (const k in MUSIC_SETS) delete MUSIC_SETS[k]; for (const k in MUSIC_STINGS) delete MUSIC_STINGS[k];
    SAVE.sound = true; SAVE.vol = SAVE.musVol = 1; SAVE.tutDone = true; AU.init(); await AU.ctx.resume();
    startMission(1); hideScreen(); G.state = 'play'; G.tut = null; G.intro = null; G.player.dropT = 0; G.aliens.length = 0; G.patrols.length = 0; for (const n of G.world.nests) { n.x = n.y = 1e5; }
    const starts = [], raw = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (t, ...a) { if (this.buffer) starts.push({ t, d: +this.buffer.duration.toFixed(2), loop: this.loop, now: AU.ctx.currentTime }); return raw.call(this, t, ...a); };
    const tick = () => { const play = G.state === 'play'; AU.update(play ? .02 : 0, false, false, 0, false, play ? musicMood() : { live: false }); }, id = setInterval(tick, 20);
    const osc = OscillatorNode.prototype.start; let oscs = 0; OscillatorNode.prototype.start = function (...a) { oscs++; return osc.apply(this, a); };
    await wait(400); o.none = [MUSIC.set, oscs]; // no sets: the synth score
    const lv = { calm: { bed: 1 }, tense: { bed: 1, pulse: .5 }, fight: { pulse: 1, drums: .8 }, heavy: { pulse: 1, drums: 1, brass: 1 } };
    const set = (more) => Object.assign({ bpm: 240, beats: 4, bars: 4, dir: 'sounds/music/_t/', sections: ['a', 'b'], stems: ['bed', 'pulse', 'drums', 'brass'], levels: lv }, more);
    MUSIC_SETS.swarm = set({ sections: ['a', 'broken', 'b'], hits: { enter: 'hit-enter', clear: 'hit-clear' } }); MUSIC_SETS['boss-swarm'] = set({ sections: ['boss'] }); MUSIC_SETS.menu = set({ sections: ['menu'], levels: { calm: { bed: 1 } } });
    MUSIC_SETS.extract = set({ sections: ['ex'], levels: { call: { bed: 1 }, hold: { pulse: 1 }, last: { pulse: 1, brass: 1 } } }); MUSIC_SETS.tithe = set({ sections: ['broken'] });
    for (const k of ['win', 'lose', 'drop', 'objective', 'boss', 'bossdown']) MUSIC_STINGS[k] = { file: '_t/sting-' + k, vol: .8, duck: .3 };
    o.load = await until(() => MUSIC.set === 'swarm', 5); await wait(300); o.calm = [MUSIC.state, MUSIC.levels];
    const a = starts.filter(s => s.loop && s.d === 4); o.sync = [a.length, new Set(a.map(s => s.t)).size];
    // alternating sections, exactly at the loop end
    const t0 = MUSIC.start; o.alt = await until(() => MUSIC.section === 'b', 6); o.seam = Math.abs(MUSIC.start - t0 - 4);
    const b = starts.filter(s => s.loop && s.d === 4).slice(4); o.sync2 = [b.length, new Set(b.map(s => s.t)).size];
    // a fight
    const oscBefore = oscs; starts.length = 0; const p = G.player;
    for (let i = 0; i < 6; i++) { const x = spawnAlien('skitter', p.x + 200 + i * 30, p.y, true); x.aggro = true; }
    o.fightIn = await until(() => MUSIC.levels.drums > .6, 4); o.fight = [MUSIC.state, starts.filter(s => !s.loop && s.d === .5).length];
    for (let i = 0; i < 3; i++) { const x = spawnAlien('brute', p.x - 200 - i * 60, p.y, true); if (x) x.aggro = true; } o.heavyIn = await until(() => MUSIC.levels.brass > .8, 4);
    G.aliens.length = 0; o.calmIn = await until(() => MUSIC.state === 'calm', 20); await wait(3500); o.calmLv = MUSIC.levels; o.hits = starts.filter(s => !s.loop && s.d === .5).length; o.oneScore = oscs - oscBefore;
    // pause: the score stays, muffled and quieter; the effects are off
    const an = AU.ctx.createAnalyser(); an.fftSize = 4096; AU.kit.music.connect(an); await wait(200); const buf = new Float32Array(4096), rms = () => { an.getFloatTimeDomainData(buf); return Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / 4096); };
    o.loud = rms(); G.state = 'pause'; await wait(1500); o.pause = [rms(), AU.kit.sfx.gain.value, MUSIC.set]; G.state = 'play'; await wait(1200); o.back = rms();
    // boss, stinger when it falls, back to the front
    let boss = true; const mm = musicMood; musicMood = () => Object.assign(mm(), { boss }); o.bossIn = await until(() => MUSIC.set === 'boss-swarm', 6); await wait(200); o.boss = MUSIC.state;
    boss = false; G.world.alphaDead = true; o.bossOut = await until(() => MUSIC.set === 'swarm', 6); o.stings = MUSIC.stings.slice();
    // extraction
    G.phase = 'exfil'; await wait(600); o.ready = MUSIC.loaded.includes('extract/ex'); G.extractT = 60; G.extractMax = 60; o.exIn = await until(() => MUSIC.set === 'extract', 4); o.ex = [MUSIC.state];
    G.extractT = 30; await until(() => MUSIC.state === 'hold', 2); o.ex.push(MUSIC.state); G.extractT = 9; await until(() => MUSIC.levels.brass > .8, 2); o.ex.push(MUSIC.state);
    G.extractT = -1; G.result = 'win'; await wait(300); o.win = [MUSIC.set, MUSIC.stings.at(-1)]; await wait(2500); G.state = 'over'; o.menuIn = await until(() => MUSIC.set === 'menu', 4);
    // the Tithe set is broken: its front falls back to the Swarm's
    G.result = null; startMission(1); G.faction = 'tithe'; G.state = 'play'; G.player.dropT = 0; G.aliens.length = 0; o.broken = await until(() => MUSIC.set === 'swarm', 6);
    o.bytes = MUSIC.bytes; SAVE.sound = false; o.free = await until(() => MUSIC.bytes < 3e6 && !MUSIC.set, 12); SAVE.sound = true; o.again = await until(() => MUSIC.set === 'swarm', 5);
    clearInterval(id); o.failed = MUSIC.failed; o.warns = warns.filter(w => /music|audio|sound/.test(w)); return o;
  });
  console.log(JSON.stringify(R));
  assert.equal(R.none[0], null); assert.ok(R.none[1] > 0, 'without sets the synth score plays');
  assert.ok(R.load < 3); assert.equal(R.calm[0], 'calm'); assert.deepEqual(R.calm[1], { bed: 1, pulse: 0, drums: 0, brass: 0 });
  assert.deepEqual(R.sync, [4, 1], 'all stems start on one time'); assert.deepEqual(R.sync2, [4, 1]); assert.ok(R.alt < 5); assert.ok(R.seam < 1e-3, 'section B starts at the loop end');
  assert.ok(R.fightIn < 1.3, 'fight layers within about a second: ' + R.fightIn); assert.deepEqual(R.fight, ['fight', 1]); assert.ok(R.heavyIn < 1.6, 'heavy: ' + R.heavyIn);
  assert.ok(R.calmIn > 7 && R.calmIn < 16, 'calm again after ' + R.calmIn); assert.ok(R.calmLv.drums < .1 && R.calmLv.bed > .9); assert.ok(R.hits <= 2, 'hits at most once per 40 s: ' + R.hits); assert.equal(R.oneScore, 0, 'the synth score is silent meanwhile');
  assert.ok(R.pause[0] > R.loud * .02 && R.pause[0] < R.loud * .75, `pause ${R.pause[0]} of ${R.loud}`); assert.ok(R.pause[1] < .01); assert.equal(R.pause[2], 'swarm'); assert.ok(R.back > R.loud * .7);
  assert.ok(R.bossIn < 3); assert.equal(R.boss, 'fight'); assert.ok(R.bossOut < 3); assert.deepEqual(R.stings, ['boss', 'bossdown']);
  assert.ok(R.ready, 'the extraction set is decoded before the call'); assert.ok(R.exIn < 1.6); assert.deepEqual(R.ex, ['call', 'hold', 'last']);
  assert.deepEqual(R.win, [null, 'win']); assert.ok(R.menuIn < 4); assert.ok(R.broken < 6); assert.ok(R.free < 12); assert.ok(R.again < 5); assert.equal(R.failed, false); assert.deepEqual(R.warns, []);

  // ---- the real sets follow the contract in docs/audio.md
  const p2 = await g.open(), sets = await p2.evaluate(() => ({ sets: Object.assign({}, MUSIC_SETS), stings: Object.assign({}, typeof MUSIC_STINGS === 'undefined' ? {} : MUSIC_STINGS) }));
  for (const [n, s] of Object.entries(sets.sets)) {
        for (const sec of s.sections) for (const t of s.stems) assert.ok(existsSync(`${s.dir}${sec}-${t}.ogg`), `${n}: ${sec}-${t}.ogg`);
    for (const sec of s.sections) { // two sections have to fit the engine's cap; byte 39 of a Vorbis file is its channel count
      const mb = s.stems.reduce((m, t) => m + readFileSync(`${s.dir}${sec}-${t}.ogg`)[39], 0) * s.bars * s.beats * 60 / s.bpm * RATE * 4 / 1e6; assert.ok(mb <= 60, `${n}: section ${sec} is ${mb.toFixed(1)} MB decoded, 60 at most`);
    }
    for (const h of Object.values(s.hits || {})) assert.ok(existsSync(s.dir + h + '.ogg'), n + ': ' + h);
    for (const [l, m] of Object.entries(s.levels)) for (const t in m) assert.ok(s.stems.includes(t), `${n}: level ${l} names an unknown stem ${t}`);
  }
  for (const [k, d] of Object.entries(sets.stings)) { let f = d.file || k; if (!f.startsWith('sounds/')) f = 'sounds/music/' + f; if (!/\.\w+$/.test(f)) f += '.ogg'; assert.ok(existsSync(f), 'stinger ' + f); }
  console.log('Score engine passed (' + Object.keys(sets.sets).length + ' real sets)');
} finally { await g.close(); }
