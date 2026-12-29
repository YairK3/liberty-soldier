"""Score for the Tithe front: python3 tools/music/tithe.py [sections] [--scratch=dir]   (needs tools/music/fetch.sh once)

A machine that counts. 112 bpm, C minor with a stuck minor second (Db) and tritone (Gb); notes in docs/audio/tithe.md.
  a  Assessment   the press groove (kick on steps 0 7 10), ledger ticks accented every 7 sixteenths, the Demand in trombones, then with horns and choir
  b  The Count    half time, growling bass that opens on the ledger accents, the Demand at half speed
  c  Foreclosure  7/8 bars (4 x 7/8 + 4/8 per four bars), the Demand squeezed into them
Stems: bed, pulse (ticks, gated noise, spiccato cellos), engine (bass, mono), drums, brass (theme, stabs, choir, violins).
Every process is circular over the loop, so nothing jumps at the seam. The drone at the base of the bed is the same in all sections."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from orch import *
BPM, BARS = 112, 16
BEAT = SR * 60 // BPM; STEP = BEAT / 4; N = BEAT * 4 * BARS; SPS = STEP / SR   # one beat is exactly 23625 samples
OUT = 'sounds/music/tithe'; SND = 'sounds/'
M = pyloudnorm.Meter(SR)
db = lambda x: 10 ** (x / 20)
TT = np.arange(N) / SR

# ---------- plumbing: circular buses ----------
class Bus:
    def __init__(s): s.b = np.zeros((N + 12 * SR, 2), 'float32')
    def add(s, y, step, gain=1., pan=0., ms=0.):
        y = np.asarray(y, 'float32'); y = np.repeat(y[:, None], 2, 1) if y.ndim == 1 else y
        i = int(round(step * STEP + ms * SR / 1000)) % N; j = min(len(s.b), i + len(y))
        s.b[i:j] += y[:j - i] * gain * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], 'float32') * 1.414
    def loop(s): o = s.b[:N].copy(); t = s.b[N:]; o[:len(t)] += t; return o
def wrap(y, fn, pre=2):  # run a filter or shaper as if the loop had always been playing
    p = pre * SR; return fn(np.concatenate([y[-p:], y, y[:SR // 4]]))[p:p + N].astype('float32')
def eq(y, *bands):
    for k, f in bands: y = wrap(y, lambda x: filt(x, k, f))
    return y
def bell(y, f, g, q=.9):  # peaking equaliser, g in dB
    A = db(g / 2); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); a0 = 1 + al / A
    return wrap(y, lambda x: sosfilt([[(1 + al * A) / a0, -2 * np.cos(w) / a0, (1 - al * A) / a0, 1, -2 * np.cos(w) / a0, (1 - al / A) / a0]], x, axis=0))
def verb(y, ir):
    n = len(ir); assert n <= N; Y = np.fft.rfft(y, axis=0) * np.fft.rfft(ir, N, axis=0); return np.fft.irfft(Y, N, axis=0).astype('float32')
def wet(y, amt, sec=2.6, bright=3600, seed=3): return y + verb(y, hall(sec, bright, seed)) * amt if amt else y
def sweep(y, fc):  # moving low-pass: crossfades between fixed filters along the curve fc (Hz, one value per sample)
    cuts = np.geomspace(120, 9000, 9); x = np.clip(np.interp(np.log(np.clip(fc, 120, 9000)), np.log(cuts), np.arange(9)), 0, 7.999); k = x.astype(int); fr = (x - k)[:, None].astype('float32'); o = np.zeros_like(y)
    for i in range(9):
        w = np.where(k == i, 1 - fr[:, 0], 0) + np.where(k == i - 1, fr[:, 0], 0)
        if w.any(): o += wrap(y, lambda z: filt(z, 'lowpass', cuts[i])) * w[:, None]
    return o.astype('float32')
def curve(*pts):  # (bar, value) breakpoints, straight lines, back to the first value at the end of the loop
    b = [p[0] for p in pts] + [BARS]; v = [p[1] for p in pts] + [pts[0][1]]; return np.interp(TT / (BEAT * 4 / SR), b, v).astype('float32')
def duck(steps, depth, rel=.16):  # side chain: gain curve that dips on every kick
    t = np.arange(int(rel * 3 * SR)) / SR; d = np.clip(t / .004, 0, 1) * np.exp(-(t / rel) ** 1.6 * 2); g = np.zeros(N)
    for s in steps:
        i = int(s * STEP) % N; idx = (i + np.arange(len(d))) % N; g[idx] = np.maximum(g[idx], d)
    return (1 - depth * g)[:, None].astype('float32')
def at(y, lufs):  # set a bus to a loudness, so the mix below is written in LUFS
    l = M.integrated_loudness(y.astype('float64')); return y * db(lufs - l) if np.isfinite(l) else y
def drive(y, g, mix=1.): return y * (1 - mix) + np.tanh(y / (np.abs(y).max() + 1e-9) * g) / np.tanh(g) * mix * np.abs(y).max()

# ---------- synthesis ----------
R = np.random.RandomState(7)
def env(n, a=.003, d=.2, p=1.): t = np.arange(n) / SR; return np.clip(t / a, 0, 1) * np.exp(-(t / d) ** p)
def edge(y, a=.002, r=.01):
    y = y.copy(); k = int(a * SR); q = int(r * SR); s = (slice(None),) + (None,) * (y.ndim - 1); y[:k] *= np.linspace(0, 1, k)[s]; y[-q:] *= np.linspace(1, 0, q)[s]; return y
@lru_cache(None)
def noise(sec, seed=0): return np.random.RandomState(seed).randn(int(sec * SR)).astype('float32')
@lru_cache(None)
def kick(f0=46, d=.3, click=.5):
    n = int(.6 * SR); t = np.arange(n) / SR; ph = 2 * np.pi * (f0 * t + 110 * .028 * (1 - np.exp(-t / .028)) + 260 * .004 * (1 - np.exp(-t / .004)))
    y = np.tanh(np.sin(ph) * env(n, .001, d, 1.4) * 2.2); y += click * filt(noise(.6, 1) * env(n, .0005, .006), 'bandpass', [900, 4200]) * .8; return edge(y, .0005, .03)
@lru_cache(None)
def fm(f, ratio, idx, d, sec, fall=.35):  # struck metal: inharmonic FM, the high part dies first
    n = int(sec * SR); t = np.arange(n) / SR; i = idx * np.exp(-t / (d * fall))
    y = np.sin(2 * np.pi * f * t + i * np.sin(2 * np.pi * f * ratio * t) + i * .4 * np.sin(2 * np.pi * f * 2.76 * t)); return edge((y * env(n, .001, d)).astype('float32'), .001, .05)
@lru_cache(None)
def tone(f, sec, fc, acc, d, det=.006, res=.8, sq=0.):  # additive saw pair through a plucked filter (per-harmonic gain, so no aliasing)
    n = int(sec * SR); t = np.arange(n) / SR; cut = fc * (1 + acc * np.exp(-t / d)); y = np.zeros(n)
    for v, dt in enumerate((-det, det)):
        for k in range(1, int(min(70, 7000 / f)) + 1):
            a = (1 / k) * (1 - sq * (k % 2 == 0)); r = k * f / cut; y += a / np.sqrt(1 + r ** 6) * (1 + res * np.exp(-((r - 1) / .22) ** 2)) * np.sin(2 * np.pi * k * f * (1 + dt * (1 if k > 1 else 0)) * t + (k * 1.3 * v))
    return edge(y.astype('float32'), .003, .012)
@lru_cache(None)
def rec(name, semis=0., cut=0, hp=0, lp=0):  # a recording from sounds/, resampled, trimmed, filtered, peak 1
    y = load(SND + name + '.ogg')
    if semis: y = soxr.resample(y, SR * 2 ** (semis / 12), SR)
    y = filt(y, 'highpass', hp or 28)
    if lp: y = filt(y, 'lowpass', lp)
    if cut: y = y[:int(cut * SR)]
    y = edge(y, .0004, min(.04, len(y) / SR / 4)); return y / np.abs(y).max()
def boom(f=88, to=27, sec=2.2):
    n = int(sec * SR); t = np.arange(n) / SR; ph = 2 * np.pi * np.cumsum(to + (f - to) * np.exp(-t / .22)) / SR; return edge(np.tanh(np.sin(ph) * 1.8) * env(n, .004, sec * .34, 1.3), .003, .1)
def swell(name, semis, sec, **k):  # reversed metal: ends on the beat it is given
    y = rec(name, semis, **k); y = fftconvolve(y, hall(3.2, 5000, 9) , axes=0)[:int(sec * SR)][::-1]; return edge(y / np.abs(y).max() * np.linspace(0, 1, len(y))[:, None] ** 1.5, .05, .004).astype('float32')
def speaks(y):  # ms until a note reaches half of its early level
    m = np.abs(y[:int(.6 * SR)]).max(1); m = np.convolve(m, np.ones(221) / 221, 'same'); return np.argmax(m > .5 * m.max()) / SR * 1000
@lru_cache(4096)
def gm(prog, key, vel, dur): y = play(f'gm:{prog}', key, dur, vel); return y / (np.abs(y).max() + 1e-9)
def acou(b, inst, p, step, dur, vel, gain=1., pan=0., late=0., shape=None, **k):  # an acoustic note: dur in steps, human timing and level
    v = float(np.clip(vel * R.uniform(.93, 1.07), .05, 1)); sec = dur * SPS
    y = gm(int(inst[3:]), int(midi(p)), round(v * 6) / 6, round(sec, 2)) * (.3 + .7 * v) * .5 if inst[:3] == 'gm:' else play(inst, p, sec, v, R, **k)
    if shape: y = y * np.interp(np.arange(len(y)) / SR / max(sec, .05), *zip(*shape))[:, None]
    late -= min(110, max(0, speaks(y) - 12))   # players start early so that the note speaks on the beat
    b.add(y, step, gain, pan, late + R.normal(0, 5))

# ---------- the written music ----------
C, Db, D, Eb, F, Gb, G, Ab, Bb, B = 0, 1, 2, 3, 5, 6, 7, 8, 10, 11
CHORD = {'C': (0, (0, 3, 7)), 'Ab': (-4, (0, 4, 7)), 'Db': (1, (0, 4, 7)), 'Gb': (6, (0, 4, 7)), 'G': (7, (0, 4, 7, 13)), 'Eb': (3, (0, 3, 7)), 'F': (5, (0, 3, 7))}
# theme: (offset in steps, semitones above C, length in steps)
DEMAND = [(0, C, 3), (4, C, 2), (7, Db, 3), (10, C, 5), (16, Gb, 6), (22, F, 2), (24, Db, 8)]
ANSWER = [(0, C, 3), (4, C, 2), (7, Db, 3), (10, C, 5), (16, Ab, 6), (22, G, 2), (24, Gb, 8)]
RAISE = [(0, F, 3), (4, F, 2), (7, Gb, 3), (10, F, 5), (16, Ab, 6), (22, Gb, 2), (24, F, 8)]
TURN = [(0, Bb, 3), (4, Bb, 2), (7, B, 3), (10, Bb, 5), (16, B, 6), (22, Ab, 2), (24, G, 8)]
at_ = lambda th, s, k=1, lift=0: [(s + o * k, p + lift, l * k) for o, p, l in th]
SEC = {}
def unit7(names): return [(p * 64 + (0, 14, 28, 42, 56)[i], 14 if i < 4 else 8, c) for p, ph in enumerate(names) for i, c in enumerate(ph)]
SEC['a'] = dict(chords=[(i * 16, 16, c) for i, c in enumerate(['C', 'C', 'Ab', 'Ab', 'Db', 'Db', 'Gb', 'G'] * 2)],
    theme=[(at_(DEMAND, 0) + at_(ANSWER, 32), 1), (at_(DEMAND, 128) + at_(ANSWER, 160) + at_(RAISE, 192) + at_(TURN, 224), 3)])
SEC['b'] = dict(chords=[(i * 16, 16, c) for i, c in enumerate(['C', 'C', 'Eb', 'Eb', 'Gb', 'Gb', 'F', 'Db'] * 2)],
    theme=[(at_(DEMAND, 0, 2), 1), ([(128 + o * 2, p, l * 2) for o, p, l in DEMAND] + [(192, Db, 6), (200, Db, 4), (206, Eb, 6), (212, Db, 10), (224, C, 12), (236, Bb, 4), (240, Ab, 14)], 3)])
D7 = [(0, C, 2), (2, C, 2), (4, Db, 4), (8, C, 5), (14, Gb, 6), (20, F, 2), (22, Db, 6), (28, C, 2), (30, C, 2), (32, Db, 4), (36, C, 5), (42, Ab, 6), (48, G, 2), (50, Gb, 6), (56, G, 7)]
E7 = [(0, Eb, 2), (2, Eb, 2), (4, F, 4), (8, Eb, 5), (14, Gb, 6), (20, F, 2), (22, Db, 6), (28, Eb, 2), (30, Eb, 2), (32, F, 4), (36, Eb, 5), (42, Ab, 6), (48, Gb, 2), (50, F, 6), (56, B, 7)]
SEC['c'] = dict(chords=unit7([['C', 'Db', 'C', 'Gb', 'G'], ['Ab', 'Gb', 'Ab', 'Db', 'G'], ['C', 'Db', 'C', 'Gb', 'G'], ['C', 'Db', 'Eb', 'Gb', 'G']]),
    theme=[(at_(D7, 0), 1), (at_(E7, 64), 2), (at_(D7, 128), 2), (at_([(o, p, l) for o, p, l in D7 if o < 28] + [(28, Eb, 2), (30, Eb, 2), (32, F, 4), (36, Eb, 5), (42, Bb, 6), (48, Ab, 2), (50, Gb, 6), (56, B, 3), (60, G, 4)], 192), 3)])
def chord_at(sec, s):
    for a, l, c in SEC[sec]['chords']:
        if a <= s < a + l: return a, l, c
def accents(sec):  # the ledger: every 7th sixteenth, reset every two bars (in c: every half of a 7/8 bar)
    if sec == 'c': return sorted({p * 64 + k for p in range(4) for k in (0, 7, 14, 21, 28, 35, 42, 49, 56, 60)})
    return sorted({p * 32 + k for p in range(8) for k in (0, 7, 14, 21, 28)})
def kicks(sec):
    o = []
    if sec == 'a':
        for b in range(16):
            if b == 7: o += [b * 16, b * 16 + 7]; continue          # the press lifts its hand before the second half
            o += [b * 16 + k for k in ((0, 7, 10) if b % 4 < 3 else (0, 7, 10, 14))] + ([b * 16 + 3] if b >= 12 else [])
    elif sec == 'b':
        for b in range(16): o += [b * 16 + k for k in ((0, 10) if b % 2 == 0 else (0, 3, 14))] + ([b * 16 + 6] if b >= 12 else [])
    else:
        for a, l, _ in SEC['c']['chords']: o += [a + k for k in ((0, 3, 8) if l == 14 else (0, 2, 4, 6))] + ([a + 11] if a >= 192 and l == 14 else [])
    return o
def plates(sec):
    if sec == 'a': return [b * 16 + k for b in range(16) for k in (4, 12)]
    if sec == 'b': return [b * 16 + 8 for b in range(16)]
    return [a + k for a, l, _ in SEC['c']['chords'] for k in ((4, 11) if l == 14 else (4,))]

# ---------- stems ----------
def drums(sec):
    K, P, H, X = Bus(), Bus(), Bus(), Bus(); ks = kicks(sec); big = sec == 'b'
    for s in ks:
        v = 1 if s % 16 == 0 or sec == 'c' else .86; K.add(kick(49 if big else 55, .34 if big else .21, .8), s, v)
        K.add(rec('impactPunch_heavy_00' + str(s % 2), -3, .3, 40, 2500), s, .35 * v)
    for i, s in enumerate(plates(sec)):  # the plate: recorded steel, an FM clang and a short burst of dull noise
        v = 1 if i % 2 else .88
        P.add(rec(f'hitMetal_heavy_00{i % 2}', -7, 0, 90, 3200), s, .7 * v, .1); P.add(rec(f'impactPlate_heavy_00{i % 2}', -2, 0, 60, 3000), s, .7 * v, -.12)
        P.add(rec('el_metalhit', -9 if big else -5, .4, 120, 3800), s, .4 * v, .3 if i % 2 else -.3)
        P.add(fm(196 if big else 233, 1.414, 3.2, .16, .5), s, .22 * v, -.25); P.add(filt(noise(.3, 5) * env(int(.3 * SR), .001, .11 if big else .07), 'bandpass', [220, 2600]), s, .42 * v)
        if big: P.add(rec('lowFrequency_explosion_001', 0, .9, 35, 900), s, .5 * v)
    acc = set(accents(sec))
    for s in range(256):  # gear noise: closed hats made of rack clicks and hiss, opening towards the end of each half
        ph = (s % 128) / 128; n = .02 + .035 * ph + (.05 if s % 4 == 2 else 0); lv = (.5 if s % 2 else .8) * (1.25 if s in acc else 1) * (.55 + .45 * ph)
        if big and s % 2: lv *= .35
        H.add(filt(noise(.3, 11 + s % 5) * env(int(.3 * SR), .0008, n), 'highpass', 6500), s, .3 * lv, .35 if s % 4 < 2 else -.35)
        if s in acc: H.add(rec(f'hitMetal_light_00{s % 3}', 5, .12, 3500), s, .28 * lv, .5 if s % 2 else -.5)
    def tom(s, p, v, pan): X.add(play('timpani', p, 1, v, R), s, .9 * v, pan, R.normal(0, 4)); X.add(play('bassdrum', 60, 1, v, R), s, .5 * v, -pan * .5, R.normal(0, 4))
    fills = {'a': [(60, 4), (120, 8), (188, 4), (248, 8)], 'b': [(56, 8), (118, 10), (184, 8), (244, 12)], 'c': [(56, 8), (120, 8), (184, 8), (248, 8)]}[sec]
    for s0, n in fills:
        for i in range(n):
            if n - i > 3 and i % 2 and sec != 'c': continue
            tom(s0 + i, (48, 48, 43, 42)[min(3, i * 4 // n)], .45 + .5 * i / n, .5 - i / n)
    if big:
        for b in range(0, 16, 2): tom(b * 16 + 13, 43, .5, -.4); tom(b * 16 + 14, 43, .62, .1); tom(b * 16 + 15, 48, .72, .4)
    for b, g in ((0, 1.), (8, .9)): X.add(boom(), b * 16, 1.2 * g); X.add(rec('explosionCrunch_004', -4, 0, 30, 1800), b * 16, .6 * g); X.add(rec('impactPlate_heavy_000', -12, 0, 40, 2500), b * 16, .6 * g)
    for e in (128, 256): y = swell('hitMetal_heavy_001', -5, 2.1, hp=150, lp=5000); X.add(y, e - len(y) / STEP, .5)
    k = at(bell(eq(K.loop(), ('highpass', 36)), 105, 3), -20.5 if not big else -21); p = wet(drive(P.loop(), 2.2, .5), .16 if not big else .4, 1.4 if not big else 2.4); h = at(H.loop(), -33.5); x = at(wet(X.loop(), .18), -24)
    return eq(k + at(p, -23.5) + h + x, ('highpass', 28))

def engine(sec):
    L, S = Bus(), Bus(); ks = kicks(sec); kset = set(ks); acc = set(accents(sec))
    for a, l, c in SEC[sec]['chords']:
        r = CHORD[c][0]; r0 = r - 12 if r > 3 else r; bar = a // 16; lift = bar >= 8
        f = hz(36 + r0); n = int(l * SPS * SR); t = np.arange(n) / SR; S.add(edge(np.sin(2 * np.pi * f * t) * .7 + np.sin(np.pi * f * t) * (.5 if f > 60 else .15), .008, .02), a, .5)
        if sec == 'b':   # growl: one held note per bar, its filter opens on the ledger accents
            t = np.arange(n) / SR; o = np.full(n, 0.)
            for s in range(a, a + l):
                if s in acc or s in kset or (lift and s % 4 == 0): i = int((s - a) * STEP); q = np.arange(n - i) / SR; o[i:] = np.maximum(o[i:], np.exp(-q / (.16 if s in acc else .09)) * np.clip(q / .012, 0, 1) * (1 if s in acc else .6))
            cut = 130 + (1000 if lift else 700) * o; y = np.zeros(n)
            for k in range(1, 46):
                rr = k * f / cut; y += (1 / k ** .9) / np.sqrt(1 + rr ** 6) * (1 + 1.4 * np.exp(-((rr - 1) / .2) ** 2)) * (np.sin(2 * np.pi * k * f * t) + np.sin(2 * np.pi * k * f * 1.007 * t + k) * (k > 1))
            L.add(edge(y * (.55 + .45 * o), .006, .02), a, .6)
            if (a // 16) % 4 == 3: L.add(tone(hz(36 + r0 + 13), 2 * SPS, 420, 3, .06), a + 12, .5); L.add(tone(hz(36 + r0 + 12), 2 * SPS, 420, 3, .06), a + 14, .5)
            continue
        fig = {0: 0, 2: 0, 3: 0, 5: 0, 7: 1, 8: 0, 10: 0, 12: 6, 14: 0, 15: 1} if sec == 'a' else ({0: 0, 1: 0, 3: 0, 4: 12, 6: 0, 8: 1, 9: 0, 11: 6, 12: 0} if l == 14 else {0: 0, 1: 12, 2: 0, 3: 12, 4: 1, 5: 13, 6: 1, 7: 13})
        for k, iv in fig.items():
            s = a + k; ac = s in kset or k == 0; op = 1 + .9 * ((s % 128) / 128) + .5 * lift
            if sec == 'a' and bar == 7 and k > 8: continue
            L.add(tone(round(hz(36 + r0 + iv), 3), (1.7 if k in (0, 8) else .85) * SPS, round(230 * op / 40) * 40 + 0., 4.5 if ac else 2., .05 if ac else .03, sq=.5 if sec == 'c' else 0.), s, 1. if ac else .62)
    l = drive(L.loop(), 3.2, .85); l = eq(l, ('highpass', 45), ('lowpass', 3400)); s = S.loop()
    y = (at(l, -21) + at(eq(s, ('lowpass', 110)), -29)) * duck(ks, .62, .13); return y.mean(1, keepdims=True)

def pulse(sec):
    A, T_, B_, G_ = Bus(), Bus(), Bus(), Bus(); acc = set(accents(sec)); ks = kicks(sec)
    for s in range(256):
        a = s in acc; gap = sec == 'b' and s % 2 and not a
        if gap: continue
        k = s % 8; v = (1. if a else .42 + .12 * (s % 2 == 0)) * (.8 + .2 * np.sin(s / 128 * np.pi) ** 2)   # the clockwork: escapement, gear, and a register that rings the seventh
        T_.add(rec('reloadRifle_0', 7, .035, 1800, 9000) if s % 2 else rec('rack_0', 3, .03, 1500, 9000), s, .5 * v, -.5 if s % 2 else .5)
        T_.add(play('woodblock' if s % 2 else 'claves', 60, .1, .3 + .4 * a, R), s, .17 * v, .25 if k < 4 else -.25)
        if a: T_.add(fm(hz(84 if s % 32 else 85), 3.51, 1.2, .07, .3), s, .16, .6 if s % 2 else -.6); T_.add(rec('hitMetal_medium_000', 4, .15, 500, 5000), s, .3, -.3)
    for a, l, c in SEC[sec]['chords']:  # spiccato cellos: stark cells of seven notes over the ledger
        r, q = CHORD[c]; r = r - 12 if r > 5 else r; cell = (0, 7, 0, q[1], 0, 1, 0)
        for k in range(l):
            s = a + k; j = (s % (32 if sec != 'c' else 64)) if sec != 'c' else k; i = j % 7; hi = s >= 128; phr = (s % 64) / 64
            if sec == 'b' and i in (1, 6) : continue
            if sec == 'a' and s < 64 and i in (2, 4) and k % 2: continue     # it starts with holes and fills up
            v = (.86 if i == 0 else .5 if i % 2 else .4) + .16 * phr
            acou(A, 'cello_spic', 48 + r + cell[i], s, 1, v, .8, -.3)
            if hi or i == 0: acou(A, 'cello_spic', 60 + r + cell[i], s, 1, v * .8, .5 if hi else .4, .35, 4)
            if i == 0: acou(A, 'gm:45', 36 + r, s, 2, .7, .6, .05)
    beat = [s for b in range(16) for s in (b * 16, b * 16 + (7 if sec != 'b' else 3))] if sec != 'c' else [a + k for a, l, _ in SEC['c']['chords'] for k in ((0, 8) if l == 14 else (0, 4))]
    for s in beat: B_.add(filt(kick(50, .16, 0.), 'lowpass', 180), s, .9 if s % 16 == 0 else .6)   # a soft heart for the tense state; the real kick covers it
    n = np.stack([np.roll(np.resize(noise(20., 21), N), 0), np.resize(noise(20., 22), N)], 1).astype('float32'); n[-2000:] *= np.linspace(1, 0, 2000)[:, None]; n[:2000] *= np.linspace(0, 1, 2000)[:, None]   # gated steam: the gate is a ledger pattern, its band drifts
    g = np.zeros(N, 'float32')
    for s in range(256):
        if s % 7 in (0, 3, 5) or (s % 128 > 96 and s % 2 == 0): i = int(s * STEP); m = int(STEP * (.45 + .4 * (s % 7 == 0))); w = np.minimum(1, np.minimum(np.arange(m) / 130, (m - np.arange(m)) / 260)); g[i:i + m] = w * (1 if s % 7 == 0 else .55)
    n = sweep(eq(n, ('highpass', 350)), 700 * 2 ** (1.6 * np.sin(2 * np.pi * TT * 3 * SR / N - 1.2) + .5)); G_.b[:N] = n * g[:, None]
    ost = at(wet(eq(A.loop(), ('highpass', 90)), .2, 2., 3400), -23.5); tick = at(wet(T_.loop(), .1, 1.6, 6000), -29); st = at(G_.loop(), -33)
    return (ost + tick + st * curve((0, .5), (7, 1.2), (8, .6), (15, 1.3))[:, None]) * duck(ks, .22, .1) + at(B_.loop(), -34)

def brass(sec):
    T_, H, S, Q, X = Bus(), Bus(), Bus(), Bus(), Bus(); big = sec == 'b'
    sh = [(0, .75), (.08, 1), (.4, .72), (.95, 1.), (1.2, 1)]; long = [(0, .7), (.06, 1), (.25, .6), (.9, 1.12), (1.3, 1.1)]
    for line, lvl in SEC[sec]['theme']:   # lvl 1: low brass alone; 2: horns join an octave up; 3: harmony, choir and violins too
        for o, p, l in line:
            v = (.84 if o % 16 == 0 else .7) + .08 * (lvl == 3) + (.06 if l >= 6 else 0); e = long if l >= 6 else sh; d = l * .92
            for pan, late in ((-.3, 0), (.05, 9), (.25, 16)): acou(T_, 'trombone', 48 + p, o, d, v, .55, pan, late, e)
            acou(T_, 'tuba', 36 + p, o, d, v, .75, .1, 4, e); acou(T_, 'gm:57', 48 + p, o, d, v, .3, -.1, 0, e)
            if lvl > 1:
                for pan, late in ((-.55, 6), (-.35, 14)): acou(H, 'horn', 60 + p, o, d, v, .6, pan, late, e)
            if lvl > 2:
                a, cl, c = chord_at(sec, o); r, iv = CHORD[c]; tones = [x for x in range(60 + p - 9, 60 + p - 2) if (x - r) % 12 in iv]
                if tones and l >= 3: acou(H, 'horn', tones[-1], o, d, v * .85, .42, .4, 10, e)
                acou(S, 'violins', 72 + p, o, d, v * .8, .4, .3, 8, e); acou(S, 'gm:48', 72 + p, o, d, v * .75, .3, -.3, 4, e)
    for a, l, c in SEC[sec]['chords']:
        r, iv = CHORD[c]; r = r - 12 if r > 3 else r; third = a >= 128
        for k in ((0, 10) if sec == 'a' else (0,) if big else (0, 8) if l == 14 else (0, 4)):   # stabs: tuba, trombones and bass section, short and hard
            v = .95 if k == 0 else .74; w = 2 if not big else 5; e = [(0, 1), (.6, .8), (1.1, .5)]
            acou(T_, 'tuba', 36 + r if r > -7 else 48 + r, a + k, w, v, .7, 0, 0, e); acou(T_, 'trombone', 36 + r + 12, a + k, w, v, .5, -.4, 5, e); acou(T_, 'trombone', 48 + r + 7, a + k, w, v, .4, .4, 8, e); acou(T_, 'gm:43', 36 + r, a + k, w, v, .45, .2, 0, e)
        if third and a % 32 == 0 or (sec == 'c' and a >= 192):   # choir only where the section peaks
            for i, t in enumerate(iv[:3]): acou(Q, 'gm:52', 60 + (r + t) % 12, a, (32 if sec != 'c' else l) * .98, .8, .5, (-.6, .1, .6)[i], 0, [(0, .5), (.5, 1), (1, .85), (1.5, .8)])
            acou(Q, 'gm:52', 72 + (r % 12), a, (32 if sec != 'c' else l) * .98, .7, .35, 0, 0, [(0, .3), (.7, 1), (1.5, .8)])
    for s0, s1, p in {'a': ((96, 128, 67), (224, 256, 71)), 'b': ((112, 128, 73), (224, 256, 72)), 'c': ((56, 64, 71), (120, 128, 71), (184, 192, 71), (240, 256, 74))}[sec]:  # tremolo violins tighten the screw into each half
        for q in (0, 1, 6): acou(S, 'gm:44', p + q, s0, s1 - s0, .8, .3, (q - 3) / 5, 0, [(0, .1), (.96, 1), (1.02, 0), (2, 0)])
    for b in (range(0, 16, 4) if not big else range(0, 16, 2)):   # struck chimes of the ledger office
        X.add(fm(hz(48 + (0 if b % 8 == 0 else 6)), 1.414, 4, 1.1, 3.), b * 16, .5, .4); X.add(rec('impactMetal_001', -10, 0, 60, 2500), b * 16, .5, -.4)
    t = T_.loop(); h = H.loop(); lo = eq(t, ('highpass', 45)); lo = bell(bell(drive(lo, 2.4, .35), 180, 3.5), 720, -4, .8)
    y = at(wet(lo, .26), -20.5) + at(wet(bell(bell(h, 330, 4), 760, -4, .8), .34), -23.5) + at(wet(bell(eq(S.loop(), ('highpass', 260)), 800, -3), .4), -26.5) + at(wet(eq(Q.loop(), ('highpass', 240), ('lowpass', 4200)), .8, 3.6, 3200, 5), -25.5) + at(wet(X.loop(), .4), -31)
    return eq(y, ('lowpass', 6500)) * duck(kicks(sec), .18, .1)

def bed(sec):
    far = Bus(); mot = Bus(); pad = Bus(); wind = Bus()
    base = N / SR; q = lambda f: round(f * base) / base   # drone partials make whole cycles in the loop: seamless inside a section and between sections
    d = np.zeros((N, 2)); lfo = lambda k, p, lo: lo + (1 - lo) * (.5 + .5 * np.sin(2 * np.pi * k * TT / base + p))
    for f, a, k, p in ((32.703, .5, 1, 0), (65.406, .9, 2, 1), (65.9, .5, 3, 2), (98., .32, 2, 4), (130.8, .22, 5, 0), (138.6, .1, 3, 5), (185., .07, 2, 2.6), (261.6, .05, 7, 1), (392., .025, 5, 3)):
        for c in (0, 1): d[:, c] += a * np.sin(2 * np.pi * q(f + c * .06 * (f > 90)) * TT + c * 1.1 * (f > 90)) * lfo(k, p + c * .7 * (f > 90), .35)
    d = np.tanh(d * .8).astype('float32')
    eng = load(SND + 'spaceEngineLow_000.ogg')[:int(4.4 * SR)]; h = len(eng) // 2; w = np.hanning(len(eng))[:, None]   # a plant running somewhere below: overlapped grains of a recorded engine
    for i in range(int(N / h) + 1): wind.add(eng * w, (i * h) / STEP if i * h < N else 0, .5 if i * h < N else 0, .3 * (-1) ** i)
    far1 = {'a': (0, 44, 84, 128, 180, 216), 'b': (0, 52, 92, 144, 176, 228), 'c': (0, 28, 84, 112, 168, 224)}[sec]
    for i, s in enumerate(far1):   # the work cycle, far off: press, answer, vent, servo; never quite regular
        near = (1, .55, .8, .45, .9, .6)[i]; far.add(rec('el_fabpress', -14, 0, 40, 1500), s, .8 * near, -.5); far.add(rec('impactPlate_heavy_001', -9 - i % 2, 0, 35, 900), s, .9 * near, -.45); far.add(rec('el_mstep', -5, 0, 30, 700), s + 7, .55, -.2)
        far.add(rec(('el_servo', 'el_heavyservo', 'el_doors')[i % 3], -12, 0, 80, 1300), s + 11, .3, .6); far.add(rec('hitMetal_medium_001', -11, 0, 80, 1600), s + 14, .35, .2)
        if i % 2: far.add(rec('el_vent', -8, 0, 200, 2200), s + 20, .16, .7)
        if i % 4 == 2: far.add(rec('el_machinecall', -17, 0, 90, 1400), s + 22, .4, -.7)
    for s in accents(sec): far.add(rec('reloadRifle_0', -2, .05, 700, 4500), s, .12, .4 if s % 2 else -.1)   # the ledger, two rooms away
    frag = {'a': [(48, 'x', [(0, C), (4, C), (7, Db), (10, C)]), (176, 'h', [(0, Gb), (6, F), (8, Db)])], 'b': [(40, 'h', [(0, C), (8, Db), (14, C)]), (112, 'x', [(0, Gb), (6, F), (8, Db)]), (216, 'x', [(0, C), (4, C), (7, Db), (10, C)])],
            'c': [(28, 'x', [(0, Gb), (6, F), (8, Db)]), (92, 'x', [(0, Gb), (6, F), (8, Db)]), (160, 'h', [(0, C), (4, C), (7, Db), (12, Gb)])]}[sec]
    for s0, kind, ns in frag:   # the Demand in pieces: struck glass and piano, or one horn
        for o, p in ns:
            if kind == 'x': mot.add(fm(hz(72 + p), 3.5, .9, .9, 3.), s0 + o, .28, .3); acou(mot, 'piano', 60 + p, s0 + o, 8, .5, .5, -.2)
            else: acou(mot, 'horn', 48 + p, s0 + o, 7 if o > 6 else 4, .3, .7, .35, 0, [(0, .3), (.3, 1), (1, .6), (1.5, .3)])
    ch = SEC[sec]['chords'] if sec != 'c' else [(p * 64 + k * 32, 32, c) for p in range(4) for k, c in enumerate(('C', 'Gb') if p % 2 == 0 else ('Ab', 'Db'))]
    last = None
    for a, l, c in ch:   # a thin string bed changes under the drone, bowed in and out so it never reads as an organ
        if c == last: continue
        last = c; r, iv = CHORD[c]; ln = 32 if sec != 'c' and c not in ('Gb', 'G', 'F', 'Db') or sec == 'c' else 18
        for i, t in enumerate((iv[1], iv[2])): acou(pad, 'cello', 48 + (r + t) % 12, a, ln, .3, .6, (-.5, .4)[i], 0, [(0, .05), (.4, 1), (.75, .8), (1.02, .1), (2, 0)], attack=.5, release=.9)
        if a >= 128: acou(pad, 'violins', 72 + (r + iv[2]) % 12, a + 2, ln - 2, .25, .3, .6, 0, [(0, .0), (.6, 1), (1.02, .1), (2, 0)], attack=.8, release=.9)
    f = far.loop(); big = verb(f, hall(4.6, 2200, 11)); f = eq(f, ('lowpass', 1100)) * .35 + big * .5
    m = mot.loop(); m = m * .35 + verb(m, hall(4.6, 3000, 12)) * .5
    return at(d, -30.5) + at(eq(wind.loop(), ('lowpass', 500)), -36) + at(f, -29) + at(m, -29.5) + at(wet(pad.loop(), .7, 3.6, 2600, 5), -29.5)

def hits():
    """one-shots: a fight starts (the press comes down, low brass on C with Db under it), a fight ends (steam, and the falling end of the Demand far away)"""
    b = Bus(); b.add(kick(49, .4, .8), 0, .9); b.add(boom(98, 29, 2.4), 0, .55); b.add(rec('impactPlate_heavy_000', -7, 0, 45, 3200), 0, .5, -.2); b.add(rec('hitMetal_heavy_000', -9, 0, 80, 3200), 0, .4, .2)
    b.add(fm(hz(48), 1.414, 4, .9, 2.6), 0, .16, .3); m = Bus(); e = [(0, 1), (.3, .55), (1, .9), (1.3, .5)]
    for i, p, w in (('tuba', 36, 7), ('trombone', 48, 7), ('trombone', 43, 7), ('trombone', 49, 7), ('gm:57', 36, 7)): acou(m, i, p, 1, w, .95, .5, (-.4, .4, 0)[p % 3], 0, e)
    for k in range(6): m.add(rec(f'hitMetal_light_00{k % 3}', 3, .12, 1500, 7000), 8 + k * 7 / 6 * .8, .1 * (1 - k / 7), .5 * (-1) ** k)
    c = Bus(); c.add(rec('el_vent', -6, 0, 160, 3000), 0, .4, .3); c.add(rec('impactPlate_heavy_001', -9, 0, 35, 900), 0, .7, -.3); c.add(rec('el_servo', -10, 0, 80, 1500), 5, .2, .5)
    for o, p in ((4, Gb), (10, F), (12, Db)): acou(c, 'horn', 48 + p, o, 16 if p == Db else 5, .4, .8, -.2, 0, [(0, .3), (.3, 1), (1, .5), (1.4, .1)]); c.add(fm(hz(60 + p), 3.5, .7, 1.2, 3.), o, .14, .3)
    for name, y, sec, rv, pk in (('hit-enter', b.b[:N] + bell(m.loop(), 720, -3), 4.2, .22, .6), ('hit-clear', c.b, 6.5, .6, .28)):
        n = int(sec * SR); y = y[:n]; y = y + fftconvolve(y, hall(3.6, 3000, 5), axes=0)[:n] * rv; q = int(1.6 * SR); y[-q:] *= (np.linspace(1, 0, q)[:, None] ** 2); y = filt(y, 'highpass', 30).astype('float64'); y *= pk / np.abs(y).max()
        encode(y, f'{OUT}/{name}.ogg', 4.5); print(f'{name}: {sec} s, {M.integrated_loudness(y):.1f} LUFS, peak {pk}')

STEMS = dict(bed=bed, pulse=pulse, engine=engine, drums=drums, brass=brass)
# must match js/01c-music-tithe.js
LEVELS = dict(calm=dict(bed=1), tense=dict(bed=.85, pulse=.75), fight=dict(bed=.5, pulse=.9, engine=.95, drums=.9, brass=.3), heavy=dict(bed=.4, pulse=.8, engine=1, drums=1, brass=1))
def state(o, st): return sum(np.broadcast_to(o[k], (N, 2)) * g for k, g in LEVELS[st].items())
def limit(o, ceil=.86):  # one gain curve for all stems, taken from the full mix, so the sum never clips and the balance holds
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    p = np.abs(state(o, 'heavy')).max(1); g = np.minimum(1, ceil / np.maximum(p, 1e-6)); k = int(.012 * SR); g = uniform_filter1d(minimum_filter1d(g, 2 * k + 1, mode='wrap'), k, mode='wrap'); return g[:, None].astype('float32')
def build(sec):
    global R; R = np.random.RandomState(100 + ord(sec)); o = {k: f(sec) for k, f in STEMS.items()}
    for _ in range(2):
        g = db(-16 - M.integrated_loudness(state(o, 'heavy').astype('float64'))); o = {k: v * g for k, v in o.items()}; lim = limit(o); o = {k: v * lim for k, v in o.items()}
    return o, lim.min()
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a[0] != '-']; scratch = next((a[10:] for a in sys.argv if a.startswith('--scratch=')), None); os.makedirs(OUT, exist_ok=True)
    R = np.random.RandomState(5); hits()
    for sec in args or 'abc':
        o, lim = build(sec); print(f'{sec}: {N / SR:.2f} s, limiter at most {20 * np.log10(lim):.1f} dB')
        for k, v in o.items(): encode(v, f'{OUT}/{sec}-{k}.ogg', 4.5); print(f'  {k:7s} {M.integrated_loudness(np.broadcast_to(v, (N, 2)).astype("float64")):6.1f} LUFS  {os.path.getsize(f"{OUT}/{sec}-{k}.ogg") // 1024} KB')
        for st in LEVELS: y = state(o, st); print(f'  {st:7s} {M.integrated_loudness(y.astype("float64")):6.1f} LUFS  peak {np.abs(y).max():.2f}')
        if scratch: os.makedirs(scratch, exist_ok=True); [sf.write(f'{scratch}/{sec}-{k}.wav', np.broadcast_to(v, (N, 2)), SR, subtype='FLOAT') for k, v in o.items()]
