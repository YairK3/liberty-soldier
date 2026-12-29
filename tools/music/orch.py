"""Offline orchestra for the game's score. Run tools/music/fetch.sh once.

  from orch import *
  S = Song(bpm=120, beats=4, bars=16)              # one loop; every stem of a set has exactly this length
  st = S.stem('strings')                           # stereo stem
  st.note('cello_spic', 'D2', beat=0, dur=.5, vel=.8, gain=.7, pan=-.2)
  st.note('gm:48', 'D4', ...)                      # any General MIDI program of FluidR3 (0-based); 'gm:drum' plays the drum kit by key number
  st.audio(array_or_mono, beat, gain, pan)         # your own synthesis (44.1 kHz)
  S.render('sounds/music/swarm', 'fight-a', room=.25)   # writes <dir>/fight-a-<stem>.ogg, seamless loops, and prints loudness

Notes ring past the end of the loop and are folded back onto its start, reverb included, so loops are seamless.
Instruments: horn trombone tuba cello cello_spic violins timpani bassdrum woodblock claves piano (VSCO/VCSL, CC0), gm:N (FluidR3, MIT).
Pitches: 'C4' = 60 or a MIDI number. All stems get one shared gain, so the balance you write is the balance the game plays."""
import glob, hashlib, os, re, struct, subprocess, tempfile
import numpy as np, soundfile as sf, soxr, pyloudnorm
from functools import lru_cache
from scipy.signal import fftconvolve, butter, sosfilt
SR = 44100
D = os.environ.get('LS_SAMPLES', '/tmp/smp'); CACHE = os.path.join(D, 'cache'); os.makedirs(CACHE, exist_ok=True)
SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
_V1, _V2 = D + '/m1/package/VSCO-2-CE/', D + '/m2/package/VSCO-2-CE/'
_SRC = {  # glob, dynamic-layer regex
    'horn': (_V1 + 'Brass/F Horn/sus/*.wav', r'_v(\d)'), 'trombone': (_V1 + 'Brass/Tenor Trombone/sus/*.wav', r'_v(\d)'), 'tuba': (_V1 + 'Brass/Tuba/sus/*.wav', r'_v(\d)'),
    'cello': (_V2 + 'Strings/Cello Section/susvib/*.wav', r'_v(\d)'), 'cello_spic': (_V2 + 'Strings/Cello Section/spic/*.wav', r'_v(\d)'), 'violins': (_V2 + 'Strings/Violin Section/susVib/*.wav', r'_v(\d)'),
    'timpani': (_V2 + 'Percussion/Timpani/*.wav', None), 'piano': (_V1 + 'Keys/Upright Piano/*.wav', None),
    'bassdrum': (_V2 + 'VSCO 1 Percussion/drums/bass/*.wav', None), 'woodblock': (D + '/m1/package/VCSL/**/Woodblock/*.wav', None), 'claves': (D + '/m1/package/VCSL/**/Claves/*.wav', None)}
UNPITCHED = {'bassdrum', 'woodblock', 'claves'}
_N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(p):
    if not isinstance(p, str): return p
    m = re.match(r'([A-G])([#b]?)(-?\d)$', p); return _N[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1)
hz = lambda p: 440 * 2 ** ((midi(p) - 69) / 12)
def load(path):
    y, sr = sf.read(path, dtype='float32', always_2d=True)
    if y.shape[1] == 1: y = np.repeat(y, 2, 1)
    if sr != SR: y = soxr.resample(y, sr, SR)
    on = np.argmax(np.abs(y).max(1) > .02 * np.abs(y).max()); return y[max(0, on - 64):]
def _f0(y):  # median pitch of the steady part, as a fractional MIDI note
    import librosa
    m = y.mean(1)[int(.05 * SR):int(1.6 * SR)]
    f, v, _ = librosa.pyin(m, fmin=26, fmax=1600, sr=SR, frame_length=8192, hop_length=2048)
    f = f[~np.isnan(f)]; return float(69 + 12 * np.log2(np.median(f) / 440)) if len(f) else None
@lru_cache(None)
def zones(inst):
    pat, dyn = _SRC[inst]; fs = sorted(glob.glob(pat, recursive=True))
    if not fs: raise SystemExit('no samples for ' + inst + ': run tools/music/fetch.sh')
    c = os.path.join(CACHE, inst + '.zones'); out = []
    if os.path.exists(c): return [(float(a), int(b), f) for a, b, f in (l.rstrip('\n').split('\t') for l in open(c))]
    for f in fs:
        m = re.search(r'_([A-G]#?)(\d)_', os.path.basename(f))  # VSCO names its octaves one lower than C4 = 60
        if inst in UNPITCHED: p = 60.
        elif inst == 'piano': p = 21. + 2 * int(f[-7:-4])
        elif m: p = float(midi(m[1] + m[2]) + 12)
        else: p = _f0(load(f)) + 12  # timpani: the tracker lands an octave under the strike tone
        d = re.search(dyn, os.path.basename(f)) if dyn else None; out.append((p, int(d[1]) if d else 1, f))
    open(c, 'w').write(''.join(f'{a}\t{b}\t{f}\n' for a, b, f in out)); return out
@lru_cache(512)
def _raw(path): return load(path)
@lru_cache(4096)
def _pitched(path, semis):
    y = _raw(path); return y if abs(semis) < .02 else soxr.resample(y, SR * 2 ** (semis / 12), SR)
@lru_cache(4096)
def _gm(prog, key, vel, dur):  # one note through fluidsynth, dry
    c = os.path.join(CACHE, hashlib.md5(f'{prog}|{key}|{vel}|{dur}'.encode()).hexdigest() + '.wav')
    if not os.path.exists(c):
        ch = 9 if prog == 'drum' else 0; var = lambda n: bytes([n >> 14 & 127 | 128, n >> 7 & 127 | 128, n & 127])
        ev = (b'' if ch else b'\x00' + bytes([0xC0, int(prog)])) + b'\x00' + bytes([0x90 | ch, key, vel]) + var(int(dur * 960)) + bytes([0x80 | ch, key, 0]) + var(2400) + b'\xff\x2f\x00'
        mid = tempfile.mktemp('.mid'); open(mid, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(ev)) + ev)  # 480 ppq at 120 bpm = 960 ticks/s
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '1', '-r', str(SR), '-F', c + '.tmp.wav', SF2, mid], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); os.replace(c + '.tmp.wav', c); os.remove(mid)
    y, _ = sf.read(c, dtype='float32', always_2d=True); return y
def play(inst, pitch=60, dur=1., vel=.8, rng=np.random, attack=None, release=.18):
    """one note as a stereo array: dur in seconds, vel 0..1 picks the recorded dynamic layer and scales the level"""
    if inst.startswith('gm:'):
        prog = inst[3:]; y = _gm(prog, int(round(midi(pitch))), int(np.clip(vel * 127, 1, 127)), round(dur, 3)).copy()
    else:
        z = zones(inst); p = midi(pitch); near = min(abs(a - p) for a, _, _ in z)
        c = [q for q in z if abs(q[0] - p) < near + .6]; dy = sorted({q[1] for q in c}); want = dy[min(len(dy) - 1, int(vel * len(dy)))]
        c = [q for q in c if q[1] == want]; a, _, f = c[rng.randint(len(c))]
        y = _pitched(f, round(p - a, 2)); pk = np.abs(y[:SR]).max() or 1; y = y / pk * (.25 + .75 * vel) * .5
        if inst not in UNPITCHED and inst not in ('timpani', 'cello_spic'):
            n = int((dur + release) * SR); y = y[:n].copy(); r = min(len(y), int(release * SR)); y[-r:] *= np.linspace(1, 0, r)[:, None] ** 1.5
    if attack: k = min(len(y), int(attack * SR)); y = y.copy(); y[:k] *= np.linspace(0, 1, k)[:, None] ** 1.3
    return y
def filt(y, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), y, axis=0).astype('float32')
@lru_cache(8)
def hall(sec=2.8, bright=4200, seed=3):  # impulse response of a big dark hall: early reflections, then decaying noise that loses its highs
    r = np.random.RandomState(seed); n = int(sec * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2), 'float32')
    for c in (0, 1):
        x = r.randn(n); lo = filt(x[:, None], 'lowpass', bright * .35)[:, 0]; hi = filt(x[:, None], 'lowpass', bright)[:, 0]
        ir[:, c] = (hi * np.exp(-t * 6.9 / sec * 1.9) + lo * 1.6 * np.exp(-t * 6.9 / sec)) * np.clip(t / .03, 0, 1)
        for _ in range(9): ir[int(r.uniform(.008, .07) * SR), c] += r.choice([-1, 1]) * r.uniform(2, 6)
    ir = filt(ir, 'highpass', 90); return ir / np.sqrt((ir ** 2).sum(0).mean())
class Stem:
    def __init__(s, song, name, room): s.song, s.name, s.room, s.buf = song, name, room, np.zeros((song.n + SR * 8, 2), 'float32')
    def audio(s, y, beat, gain=1., pan=0.):
        y = np.asarray(y, 'float32'); y = np.repeat(y[:, None], 2, 1) if y.ndim == 1 else y
        i = int(round(beat * s.song.spb * SR)); j = min(len(s.buf), i + len(y))
        if i < 0: y = y[-i:]; i = 0; j = min(len(s.buf), len(y))
        if j > i: s.buf[i:j] += y[:j - i] * gain * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], 'float32') * 1.414
    def note(s, inst, pitch, beat, dur=1., vel=.8, gain=1., pan=0., human=.006, **k):
        r = s.song.rng; t = beat + r.uniform(-human, human) / s.song.spb if human and beat > 0 else beat
        s.audio(play(inst, pitch, dur * s.song.spb, float(np.clip(vel * r.uniform(.94, 1.06), 0, 1)), r, **k), max(0, t), gain, pan)
    def chord(s, inst, pitches, beat, dur=4., vel=.7, gain=1., spread=.5, **k):
        for i, p in enumerate(pitches): s.note(inst, p, beat, dur, vel, gain, (i / max(1, len(pitches) - 1) - .5) * 2 * spread, **k)
    def out(s):
        y = s.buf
        if s.room: y = y + fftconvolve(y, hall(), axes=0)[:len(y)].astype('float32') * s.room
        n = s.song.n
        if s.song.loop:
            o = y[:n].copy(); k = n
            while k < len(y): e = y[k:k + n]; o[:len(e)] += e; k += n  # fold the tail back onto the start
            return o
        last = np.nonzero(np.abs(y).max(1) > 2e-4 * (np.abs(y).max() or 1))[0]; y = y[:(last[-1] if len(last) else 1) + 1]; f = min(len(y), SR // 4); y[-f:] *= np.linspace(1, 0, f)[:, None]; return y
class Song:
    """loop=False for stingers: the tail rings out instead of folding"""
    def __init__(s, bpm, beats=4, bars=16, seed=1, loop=True): s.bpm, s.beats, s.bars, s.spb, s.loop = bpm, beats, bars, 60 / bpm, loop; s.n = int(round(bars * beats * s.spb * SR)); s.rng = np.random.RandomState(seed); s.stems = {}
    def stem(s, name, room=.22):
        if name not in s.stems: s.stems[name] = Stem(s, name, room)
        return s.stems[name]
    def render(s, folder, prefix, lufs=-16., mix=None, q=5, ceiling=.89):
        """one shared gain brings the sum (weighted by mix = { stem: level }) to `lufs`; prints the loudness of every stem"""
        os.makedirs(folder, exist_ok=True); o = {k: v.out() for k, v in s.stems.items()}; mix = mix or {k: 1 for k in o}
        n = max(map(len, o.values())); tot = sum(np.pad(o[k], ((0, n - len(o[k])), (0, 0))) * g for k, g in mix.items()); M = pyloudnorm.Meter(SR)
        L = M.integrated_loudness(np.pad(tot, ((0, max(0, SR - n)), (0, 0)))); g = 10 ** ((lufs - L) / 20); g = min(g, ceiling / max(np.abs(v).max() for v in o.values()))
        print(f'{prefix}: {n / SR:.2f} s, mix {L + 20 * np.log10(g):.1f} LUFS, peak {np.abs(tot).max() * g:.2f}')
        for k, v in o.items():
            encode(v * g, f'{folder}/{prefix}-{k}.ogg', q); print(f'  {k:12s} {M.integrated_loudness(np.pad(v, ((0, max(0, SR - len(v))), (0, 0)))) + 20 * np.log10(g):6.1f} LUFS  {os.path.getsize(f"{folder}/{prefix}-{k}.ogg") // 1024} KB')
        return tot * g
def encode(y, path, q=5):
    w = tempfile.mktemp('.wav'); sf.write(w, np.clip(y, -1, 1), SR, subtype='FLOAT'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', w, '-c:a', 'libvorbis', '-q:a', str(q), path], check=True); os.remove(w)
