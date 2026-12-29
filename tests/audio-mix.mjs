// The mix (js/01a-audio.js voices, js/01e-mix.js tables): caps, priorities, distance, ducking, places, limiter. node tests/audio-mix.mjs (about 15 s)
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const g = await game({ freeze: true, init: () => { // measure what reaches the speakers
  const c = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode && !window.meter) { const t = window.meter = this.context.createScriptProcessor(2048, 2, 2); window.top0 = 0;
    t.onaudioprocess = e => { for (const i of [0, 1]) for (const v of e.inputBuffer.getChannelData(i)) window.top0 = Math.max(window.top0, Math.abs(v)); }; c.call(this, t); c.call(t, d); } return c.call(this, d, ...a); };
} });
try {
  await g.page.mouse.click(5, 5);
  const r = await g.page.evaluate(async () => {
    const o = {}; AU.mod.ambience = () => {}; const wait = ms => new Promise(r => setTimeout(r, ms)), M = AU.mix, bad = []; const warn = console.warn; console.warn = (...a) => { if (/^(sound|audio)/.test(a[0])) bad.push(a.join(' ')); warn(...a); };
    window.__auDebug = true; SAVE.sound = true; SAVE.vol = SAVE.sfxVol = 1; SAVE.musVol = 0; AU.init(); await AU.ctx.resume();
    for (let i = 0; i < 60 && !AU.kit.has('gunRifle', 'blastHeavy', 'blastA', 'squelch', 'el_sentry', 'el_die'); i++) await wait(100);
    startMission(5); hideScreen(); G.state = 'play'; const p = G.player; p.dropT = 0; G.cam.x = p.x; G.cam.y = p.y; AU.resetField();
    const at = (n, d, a = 0) => AU.play(n, 0, G.cam.x + Math.cos(a) * d, G.cam.y + Math.sin(a) * d), started = []; let count = true; M.onStart(v => count && started.push(v.name));
    const names = AU.names(), fams = Object.fromEntries(names.map(n => [n, M.info(n).fam]));
    o.sorted = names.every(n => M.families[fams[n]] || (console.log('no family:', n), false));
    o.guess = M.classify('brutestep') === 'step' && M.classify('titandie') === 'die' && M.classify('someblast') === 'blast' && M.classify('xyz') === null;
    // a swarm: everything at once, for a second and a half
    const crowd = ['hit', 'die', 'sentry', 'bolt', 'acid', 'chitter', 'ping', 'mstep', 'growl', 'mortar', 'boom', 'metalhit', 'dog', 'jet', 'roar', 'killtick', 'cstep', 'orb', 'whistle', 'mdie']; let over = 0, top = 0;
    window.top0 = 0;
    for (let k = 0; k < 30; k++) {
      for (const n of crowd) at(n, 100 + Math.random() * 900, Math.random() * 6.28);
      const per = {}; for (const v of M.voices) per[v.fam] = (per[v.fam] || 0) + 1; for (const f in per) if (per[f] > M.families[f].cap) over++;
      top = Math.max(top, M.voices.length); await wait(45);
    }
    o.capTotal = top > 15 && top <= M.max; o.capFamily = over === 0; o.thinned = M.stats.stolen + M.stats.dropped > 50;
    // in the middle of it nothing important is lost
    started.length = 0; for (const n of ['shot', 'hurt', 'dropalarm', 'landwarn', 'bigboom', 'nuke', 'chargewarn', 'lowmag', 'siren']) AU.play(n);
    o.important = ['shot', 'hurt', 'dropalarm', 'landwarn', 'bigboom', 'nuke', 'chargewarn', 'lowmag', 'siren'].every(n => started.includes(n));
    await wait(500); o.limited = window.top0 > .2 && window.top0 < .9; o.top = window.top0;
    // worst case: everything big on top of each other
    window.top0 = 0; AU.gap({ bigboom: 0, nuke: 0, boom: 0 }); for (let k = 0; k < 12; k++) for (const n of ['nuke', 'bigboom', 'meteorhit', 'shot', 'siren']) { AU.play(n); await wait(1); } await wait(700);
    o.ceiling = window.top0 < .9; o.top2 = window.top0; AU.gap({ bigboom: .13, boom: .04 });
    // a full family: a far one makes no room, a near one does
    let far = 1; const six = ['hit', 'ping', 'metalhit', 'stonehit', 'stagger', 'wallhit'];
    for (let k = 0; k < 5 && far; k++) { AU.resetField(); for (const n of six) at(n, 20); started.length = 0; at('cshield', 1100); far = started.length; } /* again if the clock ran on between them */ at('cshield', 10); o.far = far === 0 && started.length === 1;
    // the same sound twice at once is one voice, a bit louder
    AU.resetField(); at('sentry', 300); const n0 = M.voices.length, v0 = M.voices[0].v; at('sentry', 300, 1); o.merged = n0 === 1 && M.voices.length === 1 && M.voices[0].v > v0;
    // distance and direction
    const sp = (dx, dy, f, n) => M.spatial(G.cam.x + dx, G.cam.y + dy, f, n), L = [0, 300, 600, 900, 1250].map(d => sp(d, 0, 1700, 260));
    o.fades = L.every((s, i) => !i || (s.v < L[i - 1].v || i === 1) && s.fc <= L[i - 1].fc) && sp(1701, 0, 1700, 260) === null;
    o.carries = !sp(1500, 0, M.info('hit').far) && sp(1500, 0, M.info('sentry').far).v > .05 && sp(2500, 0, M.info('bigboom').far).v > .02;
    o.pans = sp(-1200, 0).p < -.85 && sp(1200, 0).p > .85 && Math.abs(sp(0, 1200).p) < .01 && sp(200, 0).p > .1 && sp(200, 0).p < .5; o.behind = sp(0, 900).fc < sp(0, -900).fc;
    AU.resetField(); at('bigboom', 2400); const late = M.voices.find(v => v.name === 'bigboom'); at('boom', 300); const soon = M.voices.find(v => v.name === 'boom'); o.rolls = late.lag > .3 && soon.lag === 0 && late.end > late.t0 + late.lag;
    // ducks open again
    await wait(700); AU.resetField(); await wait(120); const mus = M.ducks.music; at('bigboom', 0); await wait(110); const low = mus.value; await wait(2600); o.ducks = low < .75 && mus.value > .93; o.low = [low, mus.value];
    // voices end, nodes come back
    await wait(1500); AU.play('beep'); o.drained = M.voices.length <= 2;
    // a rock in the way, and the place
    const rocks = rocksAt, rk = (x, y, r) => ({ x, y, r }), all = []; rocksAt = () => all; G.world.h25 = null; const base = { outposts: G.world.outposts, terminals: G.world.terminals, nests: G.world.nests, props: G.world.props };
    G.world.outposts = []; G.world.terminals = []; G.world.nests = []; G.world.props = []; let t = 0; const cx = G.cam.x, cy = G.cam.y;
    const place = () => { AU.resetField(); AU.update(1 / 60, false, false, 0, false, { live: true, biome: 'frost' }); return M.where; };
    o.open = place() === 'open' && M.occlude(cx + 700, cy, 700, 1e6) === 0;
    all.push(rk(cx + 350, cy, 60)); AU.resetField(); o.occluded = M.occlude(cx + 700, cy, 700, 2e6) > .4 && M.occlude(cx - 700, cy, 700, 2e6) === 0; all.length = 0;
    for (const a of [-300, -180, 0, 180, 300]) all.push(rk(p.x + a, p.y - 180, 90), rk(p.x + a, p.y + 180, 90)); o.canyon = place() === 'canyon'; all.length = 0; all.push(rk(p.x + 90, p.y, 40), rk(p.x, p.y + 90, 40), rk(p.x - 64, p.y + 64, 40)); o.base = place() === 'base';
    rocksAt = rocks; Object.assign(G.world, base);
    // every sound the game knows can be played, near and far, without a warning
    count = false; for (const n of names) { AU.resetField(); if (n !== 'pops') { AU.play(n); at(n, 600, 2); } } o.clean = bad.length === 0; o.bad = bad;
    AU.resetField(); await wait(250); window.top0 = 0; await wait(200); o.silent = window.top0 < .001; o.quiet = window.top0;
    return o;
  });
  const { top, top2, low, bad, quiet, ...flags } = r; console.log('peak in a swarm', top.toFixed(3), 'worst case', top2.toFixed(3), 'music duck', low, 'after a reset', quiet, bad);
  for (const k in flags) { assert.equal(flags[k], true, k); console.log('  ok ', k); }
} finally { await g.close(); }
