// The ambience (js/01d-ambience.js): the right bed for each planet, hour and weather, places, nothing left over between missions, seamless files.
// node tests/audio-ambience.mjs (about 40 s)
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { game } from './harness.mjs';
const g = await game({ freeze: true });
try {
  await g.page.mouse.click(5, 5);
  const files = readdirSync(new URL('../sounds/amb/', import.meta.url)).map(f => f.replace('.ogg', ''));
  const r = await g.page.evaluate(async files => {
    const o = {}, wait = ms => new Promise(r => setTimeout(r, ms)), bad = [], warn = console.warn; console.warn = (...a) => { if (/^(sound|audio)/.test(a[0])) bad.push(a.join(' ')); warn(...a); };
    // ---- pure logic
    const s = x => Object.assign({ biome: 'ash', dark: 0, weather: null, dens: 0, storm: 0, ion: 0, rain: 0, heat: 0, fight: 0, dead: false }, x), W = x => AMB.want(s(x)), keys = x => Object.keys(W(x)).sort().join();
    o.day = ['hive', 'ash', 'frost'].every(b => keys({ biome: b }) === b + '-day' && keys({ biome: b, dark: 1 }) === b + '-night'); o.dusk = keys({ dark: .5 }) === 'ash-day,ash-night';
    let least = 9, most = 0; for (let d = 0; d <= 1; d += .05) { const w = W({ dark: d }), p = Math.hypot(w['ash-day'] || 0, w['ash-night'] || 0); least = Math.min(least, p); most = Math.max(most, p); } o.even = least > most * .95; // no hole in the crossfade
    o.storm = keys({ weather: 'ashstorm', storm: 1 }) === 'ash-day,ashstorm' && W({ weather: 'ashstorm', storm: 1 }).ashstorm > 3 * W({ weather: 'ashstorm', storm: .3 }).ashstorm - 1e-6 && W({ weather: 'ashstorm', storm: 1 })['ash-day'] < W({})['ash-day'] * .5;
    o.fog = AMB.tone(s({ weather: 'fog', dens: 1 })) < 1500 && AMB.tone(s({})) > 15000; o.hazards = keys({ ion: 1 }) === 'ash-day,ion' && keys({ rain: 1 }) === 'ash-day,rain' && keys({ heat: 1 }) === 'ash-day,heat';
    o.fight = W({ fight: 1 })['ash-day'] < W({})['ash-day'] && W({ dead: true })['ash-day'] < W({})['ash-day'] * .5; o.menu = Object.keys(AMB.want({})).join() === 'ship';
    const need = ['ship', ...['hive', 'ash', 'frost'].flatMap(b => [b + '-day', b + '-night'])].concat(Object.keys(AMB.BED).slice(2), Object.keys(AMB.PLACE)); o.missing = need.filter(n => !files.includes(n));
    for (const b in AMB.SPOTS) { let g3 = [], t10 = [], ok = true, takes = new Set(); for (let i = 0; i < 300; i++) { const c = AMB.choose(b, (i % 10) / 10); if (g3.includes(c.g) || t10.includes(c.take)) ok = false; g3 = [...g3, c.g].slice(-3); t10 = [...t10, c.take].slice(-6); takes.add(c.take); if (!files.includes(c.take)) o.missing.push(c.take); } o['spots_' + b] = ok && takes.size >= 20; }
    // ---- in the running game
    window.__auDebug = true; SAVE.sound = true; SAVE.vol = SAVE.sfxVol = 1; SAVE.musVol = 0; AU.init(); await AU.ctx.resume();
    const run = async (sec, live = true) => { const t = AU.ctx.currentTime + sec; while (AU.ctx.currentTime < t) { AU.update(.05, false, false, 0, false, live ? musicMood() : null); await wait(50); } };
    const until = async (f, live) => { for (let i = 0; i < 250 && !f(); i++) await run(.1, live); return !!f(); }, playing = () => Object.keys(AMB.tracks).filter(n => AMB.tracks[n].v > .001 && AMB.tracks[n].src).sort().join();
    const begin = (level, hour, wx, hz) => { startMission(level); hideScreen(); G.state = 'play'; const p = G.player; p.dropT = 0; G.aliens.length = 0; const w = G.world; w.nests = []; w.pools = []; w.maws = []; w.terminals = []; w.cracks = []; w.hour = hour; w.weather = wx || null; envStart(); WX.gust = 0; G.hz = hz || null; };
    await run(.3, false); o.ship = await until(() => playing() === 'ship', false);
    const bio = {}; for (let l = 2; l < 9; l++) { const k = genWorld(l).pal.weather; bio[k] = bio[k] || l; }
    begin(bio.snow, 12); o.frostDay = await until(() => playing() === 'frost-day'); G.world.hour = 23; o.frostNight = await until(() => playing() === 'frost-night');
    begin(bio.ash, 12, 'ashstorm'); await run(.2); o.noLeak = !Object.keys(AMB.tracks).some(n => /frost|ship/.test(n)); WX.gust = 1; o.stormOn = await until(() => playing() === 'ash-day,ashstorm'); WX.gust = 0; WX.warned = false; await run(.4); o.stormOff = AMB.now().ashstorm < .3;
    begin(bio.spores, 12, null, { k: 'ion', t: 50, on: 12 }); o.ion = await until(() => playing() === 'hive-day,ion' && AU.kit.SMP['amb-thunder']); const heard = []; AU.mix.onStart(v => heard.push(v.name)); for (let i = 0; i < 40 && !heard.includes('thunder'); i++) { AU.play('zap'); await run(.1); } o.thunder = heard.includes('thunder');
    const p = G.player, n = { x: p.x + 200, y: p.y, holes: [], dead: false }; G.world.nests = [n]; o.nest = await until(() => /brood/.test(playing())); o.nestSpot = await until(() => heard.includes('ambnest')); n.dead = true; o.nestDead = await until(() => !/brood/.test(playing()));
    n.dead = false; n.fab = true; o.fab = await until(() => /works/.test(playing())); n.x += 3000; o.far = await until(() => !/works/.test(playing()));
    AMB.next.at = 0; o.spot = await until(() => { if (AMB.next) AMB.next.at = Math.min(AMB.next.at, AU.ctx.currentTime); return heard.includes('ambfar'); });
    begin(bio.snow, 12, null, { k: 'cryo' }); TERR.gey = [{ x: p.x + 100, y: p.y, st: 0, t: 9 }]; await until(() => AU.kit.SMP['amb-geyser']); TERR.gey[0].st = 2; TERR.gey[0].x = G.cam.x; TERR.gey[0].y = G.cam.y; o.geyser = await until(() => heard.includes('geyser')) && !AU.kit.SMP['amb-thunder'];
    G.hz = { k: 'tremor', quake: 0 }; AU.kit.SMP['amb-quake'] = AU.kit.SMP['amb-rockfall'] = AU.kit.SMP['amb-pebbles'] = AU.kit.SMP['amb-geyser']; await run(.2); G.hz.quake = 2; o.quake = await until(() => heard.includes('quakesub') && heard.includes('quakerock')); delete AU.kit.SMP['amb-quake'];
    G.state = 'menu'; await run(.4, false); o.back = Object.keys(AMB.tracks).join() === 'ship' && AMB.next === null; o.mem = AMB.mb() < 10;
    // the seams: the jump from the last to the first sample is no bigger than the steps inside the file, and neither end fades out
    o.seams = []; for (const f of need) { const b = await AU.kit.fetchBuf('sounds/amb/' + f + '.ogg'); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), n = d.length, k = 4410; let top = 0; for (let i = 1; i < n; i++) top = Math.max(top, Math.abs(d[i] - d[i - 1])); const rms = (a, z) => { let s = 0; for (let i = a; i < z; i++) s += d[i] * d[i]; return Math.sqrt(s / (z - a)); }, all = rms(0, n), e = Math.min(rms(0, k), rms(n - k, n)); if (Math.abs(d[0] - d[n - 1]) > top || e < all * .12) o.seams.push([f, d[0] - d[n - 1], top, e / all]); } }
    o.bad = bad; return o;
  }, files);
  const { missing, seams, bad, ...flags } = r; assert.deepEqual(missing, [], 'files'); for (const k in flags) console.log(flags[k] ? '  ok ' : '  NO ', k);
  assert.deepEqual(Object.keys(flags).filter(k => !flags[k]), []);
  assert.deepEqual(seams, [], 'seams'); assert.deepEqual(bad, [], 'warnings'); console.log('  ok  files, seams, no warnings');
} finally { await g.close(); }
