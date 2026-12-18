// Generates the game's sound effects with ElevenLabs (text to sound effects) from tools/sound/elevenlabs.json.
// node tools/sound/elevenlabs.mjs [raw-dir] [only=a,b] [force=1] [take=n: writes name__n.mp3, for picking between several takes]
// Needs ELEVENLABS_API_KEY (a key limited to Sound Effects is enough). Writes the raw mp3s to raw-dir (default /tmp/el/raw);
// tools/sound/el_export.py then cuts them into sounds/el_<name>.ogg. About 20 credits per second of audio.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter(a => a.includes('=')).map(a => a.split('=')));
const raw = args.find(a => !a.includes('=')) || '/tmp/el/raw';
const key = process.env.ELEVENLABS_API_KEY;
if (!key) { console.error('ELEVENLABS_API_KEY is not set'); process.exit(1); }
const table = JSON.parse(fs.readFileSync(path.join(here, 'elevenlabs.json'), 'utf8'));
delete table._;
const only = opt.only ? new Set(opt.only.split(',')) : null;
const STYLE = ', isolated game sound effect, clean recording, no music, no voice';
fs.mkdirSync(raw, { recursive: true });

const jobs = Object.entries(table).filter(([k]) => (!only || only.has(k)) && (opt.force || !fs.existsSync(path.join(raw, k + (opt.take ? '__' + opt.take : '') + '.mp3'))));
let sec = 0;
for (const [, [, d]] of jobs) sec += d;
console.log(jobs.length, 'sounds,', sec.toFixed(1), 's, about', Math.round(sec * 20), 'credits');

async function gen([name, [text, d, loop]]) {
  const body = { text: text + STYLE, duration_seconds: Math.max(0.5, Math.min(30, d)), prompt_influence: 0.6, model_id: 'eleven_text_to_sound_v2' };
  if (loop) body.loop = true;
  for (let tries = 0; tries < 4; tries++) {
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192', {
      method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (r.ok) { fs.writeFileSync(path.join(raw, name + (opt.take ? '__' + opt.take : '') + '.mp3'), Buffer.from(await r.arrayBuffer())); console.log('ok', name); return; }
    const msg = (await r.text()).slice(0, 200);
    if (r.status === 429 || r.status >= 500) { await new Promise(ok => setTimeout(ok, 2000 * (tries + 1))); continue; }
    console.log('FAIL', name, r.status, msg); return;
  }
  console.log('FAIL', name, 'retries');
}
const N = Number(opt.par || 3);
let i = 0;
await Promise.all(Array.from({ length: N }, async () => { while (i < jobs.length) await gen(jobs[i++]); }));
