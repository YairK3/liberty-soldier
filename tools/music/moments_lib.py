"""Players, drums and mixing for the big moments (menu, bosses, extraction, stingers), on top of orch.py.
What it adds: phrases with a dynamic curve that crossfades the recorded soft and loud layers, sections made of several players, a drum room,
dry and wet buses per stem, and a shared limiter whose gain curve is applied to every stem, so any sum of stems stays clean."""
import os, tempfile, numpy as np, soundfile as sf, soxr, pyloudnorm
from functools import lru_cache
from scipy.signal import fftconvolve
import orch
from orch import SR, midi, hz, zones, filt, hall, encode, D
SND = os.path.join(os.path.dirname(__file__), '../../sounds/')
orch._gm = lru_cache(48)(orch._gm.__wrapped__)
_T = {f: (float(c), float(r)) for i, f, c, r in (l.rstrip('\n').split('\t') for l in open(os.path.join(os.path.dirname(__file__), 'moments_tuning.tsv')))}
db = lambda x: 10 ** (x / 20)
GM = {'choir': 52, 'ooh': 53, 'organ': 19, 'reed': 20, 'trumpet': 56, 'gstr': 48, 'slow': 49, 'trem': 44, 'gbrass': 61, 'pizz': 45, 'harp': 46, 'bells': 14, 'syn': 87, 'saw': 38, 'oboe': 68, 'cor': 69, 'flute': 73, 'gbass': 43, 'ghorn': 60, 'gtbn': 57}

@lru_cache(160)
def _smp(path, semis, sec):  # one recording, tuned, sec seconds, steady level at -20 dBFS
    c, r = _T.get(path.replace(D + '/', ''), (0, .1)); y = orch.load(path)[:int((sec * 2 ** (semis / 12) + .3) * SR)]
    y = soxr.resample(y, SR * 2 ** ((semis - c) / 12), SR)[:int(sec * SR)]
    return y * (.1 / max(r, 1e-3))
def _pick(inst, p, k, rng):  # k 0..1 = dynamic layer
    z = zones(inst); near = min(abs(a - p) for a, _, _ in z); c = [q for q in z if abs(q[0] - p) < near + .6]; dy = sorted({q[1] for q in c}); w = dy[min(len(dy) - 1, int(k * len(dy)))]
    c = [q for q in c if q[1] == w]; a, _, f = c[rng.randint(len(c))]; return f, round(p - a, 2)
@lru_cache(64)
def _gms(prog, key, v, dur):
    y = orch._gm(prog, key, v, dur); a = y[int(.3 * SR):int(1.2 * SR)] if dur > 1.2 else y[int(.03 * SR):int(max(.3, dur) * SR)]
    return y * (.1 / max(1e-3, np.sqrt((a ** 2).mean())))
def _ext(y, n):  # a sample shorter than its note repeats its steady part, crossfaded
    while len(y) < n:
        x = int(.35 * SR); a = int(len(y) * .45); a = min(a, max(0, len(y) - 2 * x)); f = np.linspace(0, 1, x)[:, None]
        if len(y) - a <= x + 100: return np.pad(y, ((0, n - len(y)), (0, 0)))
        y = np.concatenate([y[:-x], y[-x:] * np.cos(f * np.pi / 2) + y[a:a + x] * np.sin(f * np.pi / 2), y[a + x:]])
    return y[:n].copy()
def tone(inst, p, dur, dyn, rng, att=.03, rel=.2, bend=0., skip=0.):
    """one sustained note; dyn = list of dynamics 0..1 spread over the note: they set the level (26 dB range) and crossfade the soft and loud recordings"""
    p = midi(p); n = int((dur + rel) * SR); dyn = [float(np.clip(x, .02, 1)) for x in np.atleast_1d(dyn)]; c = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(dyn)) * dur / (dur + rel) if len(dyn) > 1 else [0], dyn).astype('float32'); lo, hi = min(dyn), max(dyn); s0 = int(skip * SR)
    if inst in GM:
        q = [35, 62, 88, 108, 124]; a, b = q[min(4, int(lo * 5))], q[min(4, int(hi * 5))]; du = round(np.ceil((dur + rel + skip) * 4) / 4, 2)
        g = lambda v: _ext(_gms(str(GM[inst]), int(round(p)), v, du)[s0:], n)
        A = g(a); B = g(b) if b != a else None
    else:
        sec = float(np.ceil((n / SR + skip) / 2) * 2 + 1); r2 = np.random.RandomState(rng.randint(1 << 30))
        g = lambda k: _ext(_smp(*_pick(inst, p, k, r2), min(sec, 13.))[s0:], n)
        A = g(lo * .99); B = g(hi * .99) if hi - lo > .12 else None
    if B is not None: w = ((c - lo) / (hi - lo + 1e-6))[:, None]; A = A * np.sqrt(1 - w) + B * np.sqrt(w)
    A = A * db(26 * (c - 1))[:, None]
    if inst in GM or bend:  # small drift so that programmed voices do not stand still
        d = (rng.uniform(-5, 5) + bend * 100) / 100; A = soxr.resample(np.asarray(A, 'float32'), SR * 2 ** (d / 12), SR); A = np.pad(A, ((0, max(0, n - len(A))), (0, 0)))[:n]
    k = max(32, min(n, int(att * SR))); A[:k] *= (np.sin(np.linspace(0, np.pi / 2, k)) ** 1.5)[:, None]; r = max(32, min(n, int(rel * SR))); A[-r:] *= (np.cos(np.linspace(0, np.pi / 2, r)) ** 1.4)[:, None]
    return A
# inst, transposition, pan, seconds late, dB, wet : the players of a section. Back of the stage = later and wetter
SEC = {
    'horns': [('horn', 0, -.45, .012, 0, .5), ('horn', 0, -.2, .02, -2, .5)], 'horn': [('horn', 0, -.28, .01, 0, .55)],
    'bones': [('trombone', 0, .3, .01, 0, .38), ('trombone', 0, .5, .018, -2.5, .4)], 'tuba': [('tuba', 0, .15, .012, 0, .35)],
    'trumpets': [('trumpet', 0, .12, .01, 0, .5), ('trumpet', 0, .3, .02, -3, .5)],
    'violins': [('violins', 0, -.5, .0, 0, .35), ('gstr', 0, -.3, .012, -4, .45)], 'violins2': [('violins', 0, -.2, .006, 0, .4), ('gstr', 0, .1, .016, -5, .45)],
    'violas': [('cello', 0, .18, .004, 0, .35), ('gstr', 0, .25, .014, -5, .4)], 'cellos': [('cello', 0, .42, .0, 0, .3), ('cello', 0, .3, .012, -4, .3)], 'solo': [('cello', 0, .2, 0, 0, .42)],
    'basses': [('cello', -12, .4, .006, 0, .25), ('gbass', -12, .5, .0, -7, .2)],
    'choir': [('choir', 0, -.45, .02, 0, .7), ('ooh', 0, .1, .0, -3, .7), ('choir', 0, .5, .03, -1, .7)], 'men': [('choir', 0, -.3, .0, 0, .65), ('choir', 0, .35, .03, -1, .65)],
    'organ': [('organ', 0, -.1, .0, 0, .55), ('organ', 0, .2, .02, -4, .7)], 'trem': [('trem', 0, -.4, 0, 0, .4), ('trem', 0, .3, .02, -2, .45)]}
CB = lambda p: midi(p)
class Bus:
    def __init__(s, song, name, eq=(), wet=1., comp=0.): s.song, s.name, s.eq, s.wet, s.comp = song, name, eq, wet, comp; s.dry = np.zeros((song.n + SR * 9, 2), 'float32'); s.snd = np.zeros_like(s.dry)
    def add(s, y, beat, gain=0., pan=0., wet=.3, late=0.):
        """gain in dB; beat may be fractional; late in seconds"""
        y = np.asarray(y, 'float32'); y = np.repeat(y[:, None], 2, 1) if y.ndim == 1 else y; i = int(round((s.song.at(beat) + late) * SR)); 
        if i < 0: i += s.song.n if s.song.loop else -i   # an upbeat to the first bar belongs to the end of the loop
        m = y.mean(1, keepdims=True); w = .55; y = m * (1 - w) + y * w  # narrow the recording, then place it
        y = y * db(gain) * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], 'float32') * 1.414; j = min(len(s.dry), i + len(y))
        if j > i: s.dry[i:j] += y[:j - i]; s.snd[i:j] += y[:j - i] * wet
    def sec(s, name, p, beat, dur, dyn, gain=0., att=.03, rel=.25, human=.008, skip=0., pan=0., only=None):
        r = s.song.rng; t = r.normal(0, human); d = (s.song.at(beat + dur) - s.song.at(beat))
        for inst, tr, pn, late, g, wet in SEC[name][:only]:
            q = midi(p) + tr; y = tone(inst, q, d + r.uniform(0, .03), dyn, r, att * r.uniform(.85, 1.2), rel, r.uniform(-.03, .03), skip); s.add(y, beat, gain + g + r.uniform(-.5, .5), np.clip(pn + pan, -1, 1), wet, late + t + abs(r.normal(0, human / 2)))
    def line(s, name, notes, beat, dyn=.6, gain=0., tr=0, leg=.12, att=.05, accent=.06, **k):
        """notes = [(pitch or None, beats), ...]; dyn = number, list of points over the phrase, or f(0..1). Every note leans into the next one."""
        tot = sum(n[1] for n in notes); t = 0; f = dyn if callable(dyn) else (lambda x, d=np.atleast_1d(dyn): float(np.interp(x, np.linspace(0, 1, len(d)), d) if len(d) > 1 else d[0]))
        for i, n in enumerate(notes):
            p, b = n[:2]; a = n[2] if len(n) > 2 else 0
            if p is not None:
                strong = accent if (beat + t) % s.song.beats < .01 else (0 if b >= 1 else -accent * .6); ds = [f(t / tot) + strong + a, f((t + b * .5) / tot) + strong * .5 + a, f((t + b) / tot) + a * .5 - .02]
                s.sec(name, midi(p) + tr, beat + t, b + (leg if i < len(notes) - 1 and notes[i + 1][0] is not None else 0), ds, gain, att, **k)
            t += b
    def pad(s, name, ps, beat, dur, dyn=.4, gain=0., att=.25, rel=.6, **k):
        for p in ps: s.sec(name, p, beat, dur, dyn, gain, att, rel, human=.015, **k)
    def spic(s, p, beat, vel, gain=0., bass=False, high=False, wet=.22, pan=None):
        """short bowed note: recorded cello section; bass doubles it an octave down; high = violins cut short"""
        r = s.song.rng; p = midi(p); h = r.normal(0, .004); vel = float(np.clip(vel * r.uniform(.92, 1.08), .05, 1))
        def one(q, g, pn, lo=0):
            f, m = _pick('cello_spic', q, vel * .99, r); y = _spic(f, m); s.add(tilt(y, vel), beat, gain + g + 20 * (vel - 1), pn, wet, h + lo + abs(r.normal(0, .003)))
        if high:
            for pn, g in ((-.55, 0), (-.2, -2)): f, m = _pick('violins', p, vel * .99, r); y = _smp(f, m, 1.)[int(.09 * SR):int(.33 * SR)].copy(); y *= np.interp(np.arange(len(y)), [0, 260, len(y) * .4, len(y)], [0, 1, .7, 0])[:, None]; s.add(y, beat, gain + g + 5 + 20 * (vel - 1), pn, wet + .1, h + abs(r.normal(0, .005)))
        else: one(p, 0, .32 if pan is None else pan)
        if bass: one(p - 12, -1, .45, .004)
    def hit(s, kind, beat, vel=.8, gain=0., pan=None, wet=None, late=0., **k):
        r = s.song.rng; y, pn, w = DRUM[kind](float(np.clip(vel * r.uniform(.94, 1.05), .03, 1)), r, **k); s.add(y, beat, gain, pn if pan is None else pan, w if wet is None else wet, late + (r.normal(0, .0035) if beat > 0 else 0))
    def out(s):
        y = s.dry
        if s.wet: y = y + fftconvolve(np.pad(s.snd, ((int(.018 * SR), 0), (0, 0)))[:len(s.snd)], HALL(), axes=0)[:len(y)].astype('float32') * s.wet * .42
        n = s.song.n; loop = s.song.loop
        if loop:
            o = y[:n].copy(); k = n
            while k < len(y): e = y[k:k + n]; o[:len(e)] += e; k += n
            y = o
        def circ(y, f): 
            if not loop: return f(y)
            m = min(n, 4 * SR); return f(np.concatenate([y[-m:], y, y[:m]]))[m:m + n]
        def chain(z):
            z = filt(z, 'highpass', 28); mono = filt(z, 'lowpass', 110, 1); m = z.mean(1, keepdims=True); mm = mono.mean(1, keepdims=True); z = z - mono + mm  # the bass sits in the middle
            for f, g, q in s.eq: z = peak(z, f, g, q)
            if s.comp: z = squash(z, s.comp)
            return z.astype('float32')
        return circ(y, chain)
HALL = lru_cache(1)(lambda: hall(3.0, 3800, 11))
def peak(y, f, g, q):  # one band of EQ; q 'lo' / 'hi' = shelf
    from scipy.signal import lfilter
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c = np.cos(w)
    if q in ('lo', 'hi'):
        al = np.sin(w) / 2 * np.sqrt(2); r = 2 * np.sqrt(A) * al; k = 1 if q == 'lo' else -1
        b = [A * ((A + 1) - k * (A - 1) * c + r), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - r)]; a = [(A + 1) + k * (A - 1) * c + r, -k * 2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - r]
    else: al = np.sin(w) / 2 / q; b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], y, axis=0)
def squash(y, amt):  # slow bus compression; amt = how many dB come off the loud parts
    from scipy.ndimage import uniform_filter1d as u
    e = np.sqrt(u((y ** 2).mean(1), int(.06 * SR)) + 1e-9); ref = np.sqrt((y ** 2).mean()) + 1e-9; g = (1 + (e / (ref * 1.2)) ** 2) ** (-amt / 12); return y * u(g, int(.03 * SR))[:, None]
@lru_cache(128)
def _spic(f, m): y = _smp(f, m, 1.2).copy(); y = y / (np.abs(y).max() or 1) * .42; k = int(.25 * SR); y[-k:] *= np.linspace(1, 0, k)[:, None]; return y
def tilt(y, v): return y if v > .8 else filt(y, 'lowpass', 2200 + 14000 * v * v, 1)

# ---- drums: every hit is layered from recordings plus a synthesised body, brighter when harder ----
def _env(n, t): return np.exp(-np.arange(n) / SR / t)
def _drop(f0, f1, t, dec, n):  # falling sine
    x = np.arange(n) / SR; return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-x / t)) / SR) * np.exp(-x / dec)
def _noise(r, n, lo, hi, dec): return filt(filt(r.randn(n, 2).astype('float32'), 'lowpass', hi), 'highpass', lo) * _env(n, dec)[:, None]
@lru_cache(64)
def _bd(k, semis): z = [f for _, _, f in zones('bassdrum')]; y = orch.load(z[k]); y = y / np.abs(y).max(); return soxr.resample(y, SR * 2 ** (semis / 12), SR)[:int(2.4 * SR)]
@lru_cache(64)
def _snd(name, semis=0.):
    y, sr = sf.read(SND + name + '.ogg', dtype='float32', always_2d=True); y = soxr.resample(np.repeat(y[:, :1], 2, 1), sr * 2 ** (semis / 12), SR); y = filt(y, 'highpass', 35); return y / np.abs(y).max()
def _kit(key, v, semis=0., r=np.random): y = orch._gm('drum', key, int([50, 80, 105, 122][min(3, int(v * 4))]), .5).copy(); return soxr.resample(y, SR * 2 ** (semis / 12), SR) if semis else y
def _mix(n, *a): 
    o = np.zeros((n, 2), 'float32')
    for y, g in a: y = np.repeat(np.asarray(y)[:, None], 2, 1) if np.ndim(y) == 1 else y; m = min(n, len(y)); o[:m] += y[:m] * g
    k = min(n, SR // 5); o[-k:] *= np.linspace(1, 0, k)[:, None]; return o
def taiko(v, r, tune=0.):  # a big skin drum: recorded concert bass drum, a tuned body, a stick
    n = int(1.6 * SR); a = _bd(r.choice([0, 1, 2]) if v > .45 else r.choice([3, 4]), float(np.round(-3 + tune + r.uniform(-.3, .3), 1))); s = tilt(_noise(r, n, 500, 2600, .018 + .014 * v), v); return _mix(n, (tilt(a, v), .5), (_drop(125 * 2 ** (tune / 12), 58 * 2 ** (tune / 12), .035, .28 + .2 * v, n), .42), (s, .3 * v * v)) * db(22 * (v - 1)), r.uniform(-.15, .15), .3
def tom(v, r, tune=0.): n = int(1.2 * SR); return _mix(n, (_kit(45, v, tune, r), .55), (_bd(r.choice([0, 1, 2]), float(tune + 4)), .28), (_drop(190 * 2 ** (tune / 12), 95 * 2 ** (tune / 12), .03, .2, n), .3)) * db(20 * (v - 1)), r.uniform(-.5, .5), .32
def sub(v, r, f=36., t=1.): n = int((t * 2.2 + .3) * SR); return _mix(n, (_drop(f * 2.2, f, .06, t, n), .55)) * db(20 * (v - 1)), 0, .05
def snare(v, r): n = int(.7 * SR); return _mix(n, (_kit(38, v, -2.), .5), (_kit(40, v, -4.), .3), (_noise(r, n, 900, 5200, .07), .05 * v)) * db(24 * (v - 1)), -.12 + r.uniform(-.05, .05), .4
def rim(v, r): return _kit(37, v, -3.) * .6 * db(20 * (v - 1)), .3, .35
def crash(v, r): n = int(4 * SR); return _mix(n, (filt(_kit(49, v, -2.), 'lowpass', 7500), .8), (filt(_kit(57, v, -4.), 'lowpass', 6000), .6)) * db(20 * (v - 1)), r.choice([-.35, .35]), .35
def tam(v, r): n = int(6 * SR); y = filt(_kit(49, .9, -14.), 'lowpass', 1500 + 2500 * v); y = np.asarray(y)[:n] * np.interp(np.arange(min(n, len(y))), [0, .12 * SR, n], [.35, 1, 1])[:, None]; return _mix(n, (y, 1.1), (_kit(52, .9, -19.), .5)) * db(20 * (v - 1)), 0, .5
def swell(v, r, sec=2.4, top=5200):  # cymbal roll that rises to its beat; place it with late=-sec
    n = int(sec * SR); y = _noise(r, n, 700, top, 99); t = np.linspace(0, 1, n); c = _kit(49, .6, -5.)[:n][::-1]; return _mix(n + SR // 8, (y * (t ** 3.2)[:, None], .075), (np.pad(c, ((n - len(c), 0), (0, 0))) if len(c) < n else c, .9)) * db(20 * (v - 1)), 0, .35
def riser(v, r, sec=4., f0=55., f1=220.):
    n = int(sec * SR); t = np.linspace(0, 1, n); f = f0 * (f1 / f0) ** t; o = np.zeros(n)
    for k, d in ((1, 0), (1, .06), (1.5, -.05), (2, .03)): ph = 2 * np.pi * np.cumsum(f * k * 2 ** (d / 12)) / SR; o += (np.sin(ph) + .4 * np.sin(2 * ph) + .2 * np.sin(3 * ph)) / 4
    return _mix(n, (o * t ** 2.2 * (1 + .25 * np.sin(2 * np.pi * np.cumsum(4 + 9 * t) / SR)), .4)) * db(20 * (v - 1)), 0, .4
def tick(v, r): z = [f for _, _, f in zones('woodblock')]; y = orch.load(z[r.randint(len(z))]); y = soxr.resample(y / np.abs(y).max(), SR * 2 ** (-5 / 12), SR)[:SR // 2]; return filt(y, 'lowpass', 3500) * .35 * db(20 * (v - 1)), .45, .3
def shake(v, r): n = int(.12 * SR); y = _noise(r, n, 3800, 9000, .022); y[:180] *= np.linspace(0, 1, 180)[:, None]; return y * .3 * db(20 * (v - 1)), -.45, .15
def anvil(v, r, f=392.):  # struck steel: recorded clank for the attack, ringing partials of a free bar
    n = int(2.2 * SR); x = np.arange(n) / SR; o = np.zeros(n)
    for k, a, d in ((1, 1, .9), (1.51, .5, .7), (2.76, .5, .42), (3.9, .22, .25), (5.4, .2, .14), (8.93, .08, .06)): o += a * np.sin(2 * np.pi * f * k * r.uniform(.997, 1.003) * x + r.uniform(0, 6)) * np.exp(-x / d / (.6 + .5 * v))
    a = _snd('hitMetal_heavy_00%d' % r.randint(2), -4.); b = _snd('impactPlate_heavy_00%d' % r.randint(2), -7.); return _mix(n, (tilt(o[:, None].repeat(2, 1), v), .1), (a, .35), (tilt(b, v), .3)) * db(20 * (v - 1)), .3, .45
def plate(v, r): n = int(1.8 * SR); return _mix(n, (_snd('impactMetal_001', -5.), .55), (_snd('impactPlate_heavy_001', -12.), .4), (_drop(110, 47, .04, .22, n), .4), (_noise(r, n, 300, 1600, .05), .08)) * db(20 * (v - 1)), -.1, .4
def quake(v, r, semis=-9.): n = int(4 * SR); return _mix(n, (_snd('lowFrequency_explosion_000', semis), .6), (filt(_noise(r, n, 30, 130, .9), 'lowpass', 120), .9)) * db(20 * (v - 1)), 0, .25
def steam(v, r, sec=.5): n = int(sec * SR); y = _noise(r, n, 1500, 5000, sec * .4); k = int(.03 * SR); y[:k] *= np.linspace(0, 1, k)[:, None]; return y * .12 * db(20 * (v - 1)), r.choice([-.6, .6]), .3
def timp(v, r, p='D2'): f, m = _pick('timpani', midi(p), 0, r); y = orch.load(f); y = soxr.resample(y / np.abs(y).max(), SR * 2 ** (m / 12), SR)[:int(2.5 * SR)].copy(); y[-SR // 2:] *= np.linspace(1, 0, SR // 2)[:, None]; return tilt(y, v) * .6 * db(20 * (v - 1)), -.05, .4
def piano(v, r, p='D2', sec=4.): f, m = _pick('piano', midi(p), 0, r); y = _smp(f, m, 8.); y = y[:int(sec * SR)].copy(); k = min(len(y), int(.6 * SR)); y[-k:] *= np.linspace(1, 0, k)[:, None]; return filt(y / np.abs(y).max(), 'lowpass', 900 + 5000 * v * v, 1) * .5 * db(20 * (v - 1)), -.3, .5
def gmhit(v, r, inst='harp', p='D4', sec=1.5): y = _gms(str(GM[inst]), int(round(midi(p))), int(30 + 90 * v), sec).copy(); y = y / np.abs(y).max() * .4; return y * db(20 * (v - 1)), -.4, .5
def synbass(v, r, p='D1', sec=.3, cut=700.):  # detuned saw with a closing filter: the machine under the strings
    n = int(sec * SR); x = np.arange(n) / SR; f = hz(p); o = sum(((x * f * d + q) % 1) * 2 - 1 for d, q in ((1, 0), (1.006, .4), (.5, .2))) / 3; y = filt(o[:, None].repeat(2, 1), 'lowpass', cut * (.35 + v), 2) * np.interp(x, [0, .004, sec * .6, sec], [0, 1, .5, 0])[:, None]; return (np.tanh(y * 1.6) * .32 * db(20 * (v - 1))).astype('float32'), 0, .08
DRUM = dict(taiko=taiko, tom=tom, sub=sub, snare=snare, rim=rim, crash=crash, tam=tam, swell=swell, riser=riser, tick=tick, shake=shake, anvil=anvil, plate=plate, quake=quake, steam=steam, timp=timp, piano=piano, gm=gmhit, syn=synbass)

class Song:
    """sections: a loop of `bars` bars is cut into equal files, so a -> b -> a is one piece of music and every tail lands where it belongs"""
    def __init__(s, bpm, bars, beats=4, sections=('a',), seed=1, loop=True, breath=None): s.bpm, s.beats, s.bars, s.spb, s.loop, s.breath, s.sections = bpm, beats, bars, 60 / bpm, loop, breath, sections; s.n = int(round(bars * beats * s.spb * SR)); s.rng = np.random.RandomState(seed); s.stems = {}
    def at(s, b): return b * s.spb + (s.breath(b) if s.breath else 0)
    def stem(s, name, **k):
        if name not in s.stems: s.stems[name] = Bus(s, name, **k)
        return s.stems[name]
    def render(s, folder, levels, loud, lufs=-16., q=5, ceiling=.84, prefix=None, trims={}):
        """trims = dB per stem. The loudest level (`loud`) is brought to lufs; one limiter curve, worked out on that sum, is applied to every stem"""
        from scipy.ndimage import minimum_filter1d, uniform_filter1d as u
        os.makedirs(folder, exist_ok=True); o = {}
        for k in list(s.stems): o[k] = s.stems.pop(k).out() * db(trims.get(k, 0))
        n = max(map(len, o.values())); o = {k: np.pad(v, ((0, n - len(v)), (0, 0))) for k, v in o.items()}; M = pyloudnorm.Meter(SR); mode = 'wrap' if s.loop else 'nearest'
        lv = lambda L: sum(o[k] * L.get(k, 0) for k in o); lufsof = lambda y: M.integrated_loudness(np.pad(y, ((0, max(0, SR - len(y))), (0, 0))))
        for _ in range(3):
            g = db(lufs - lufsof(lv(levels[loud]))); w = int(.004 * SR)
            pk = np.max([np.abs(lv(L)).max(1) for L in levels.values()], 0) * g; need = np.minimum(1, ceiling / np.maximum(pk, 1e-6)); c = u(u(minimum_filter1d(need, 2 * w + 1, mode=mode), w, mode=mode), w, mode=mode)
            for k in o: o[k] = (o[k] * g * c[:, None]).astype('float32')
        print(f'== {folder} {n / SR:.3f} s, limiter at most {20 * np.log10(c.min()):.1f} dB'); os.makedirs('/tmp/momentsmus/wav', exist_ok=True)
        for l, L in levels.items(): y = lv(L); print(f'  level {l:6s} {lufsof(y):6.1f} LUFS peak {np.abs(y).max():.2f}')
        for k, v in o.items(): print(f'  {k:10s} {lufsof(v):6.1f} LUFS peak {np.abs(v).max():.2f}')
        N = len(s.sections); m = n // N if s.loop else n
        for i, a in enumerate(s.sections if s.loop else [None]):
            for k, v in o.items(): encode(v[i * m:(i + 1) * m], f'{folder}/' + (f'{a}-{k}.ogg' if s.loop else f'{prefix}.ogg'), q)
        return o
