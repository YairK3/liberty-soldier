// Records what the game really plays: node tools/sound/record.mjs <out.wav> <scene.js> [sec=20] [level=5] [q=?view=25d] [pre=file run before the scene]
// scene.js is run inside the page (async allowed; it may use every game global, plus wait(ms)). Drawing is switched off so that the game and
// the sound run in real time on a machine without a GPU. Prints loudness, peak, the number of voices and window.__report if the scene sets it, then writes a 16-bit stereo wav.
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { game } from '../../tests/harness.mjs';
const [out, scene, ...rest] = process.argv.slice(2), o = { sec: 20, level: 5, q: '', ...Object.fromEntries(rest.map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])) };
const g = await game({ init: () => { // tap the master before it reaches the (absent) speakers
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode && !window.__tap) { const c = this.context, t = window.__tap = c.createScriptProcessor(8192, 2, 2), rec = window.__rec = [[], []];
    t.onaudioprocess = e => { if (window.__recOn) for (const i of [0, 1]) rec[i].push(new Float32Array(e.inputBuffer.getChannelData(i))); }; connect.call(this, t); connect.call(t, d); window.__sr = c.sampleRate; }
    return connect.call(this, d, ...a); };
  let n = 0; window.__peakVoices = 0;
  for (const C of [AudioBufferSourceNode, OscillatorNode]) { const s = C.prototype.start; C.prototype.start = function (...a) { n++; window.__peakVoices = Math.max(window.__peakVoices, n); this.addEventListener('ended', () => n--); return s.apply(this, a); }; }
} });
try {
  const page = g.page; if (o.log) page.on('console', m => console.log(m.text())); if (o.q) await page.goto(g.url + o.q), await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  await page.mouse.click(5, 5);
  const code = (o.pre ? await readFile(o.pre, 'utf8') + '\n' : '') + (scene ? await readFile(scene, 'utf8') : '');
  const pcm = await page.evaluate(async ({ code, sec, level }) => {
    window.__auDebug = true; window.wait = ms => new Promise(r => setTimeout(r, ms)); window.draw = () => {}; try { draw = () => {}; } catch (e) {}
    SAVE.tutDone = true; SAVE.level = level; SAVE.best = Math.max(SAVE.best, level); SAVE.sound = true; SAVE.vol = SAVE.sfxVol = 1; AU.init(); await AU.ctx.resume(); await wait(6000); // let the samples decode
    startMission(level); hideScreen(); G.state = 'play'; G.tut = null; G.intro = null; input.active = true; const p = G.player; p.dropT = 0; __g.god && __g.god(); window.onblur = null;
    window.__recOn = true; const run = new (Object.getPrototypeOf(async function () {}).constructor)(code); run().catch(e => console.error(e)); await wait(sec * 1000); window.__recOn = false;
    const n = __rec[0].reduce((s, b) => s + b.length, 0), a = new Int16Array(n * 2); for (const c of [0, 1]) { let i = c; for (const b of __rec[c]) for (const v of b) { a[i] = Math.max(-1, Math.min(1, v)) * 32767; i += 2; } }
    let s = ''; const u = new Uint8Array(a.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { b: btoa(s), sr: __sr, voices: __peakVoices, report: window.__report };
  }, { code, sec: +o.sec, level: +o.level });
  const d = Buffer.from(pcm.b, 'base64'), h = Buffer.alloc(44); h.write('RIFF'); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(pcm.sr, 24); h.writeUInt32LE(pcm.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
  await writeFile(out, Buffer.concat([h, d])); console.log('peak voices', pcm.voices); if (pcm.report) console.log(JSON.stringify(pcm.report));
  console.log(spawnSync('ffmpeg', ['-hide_banner', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.split('Summary:')[1]);
} finally { await g.close(); }
