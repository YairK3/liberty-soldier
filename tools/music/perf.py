"""Performance layer on top of orch.py: turns the sampled instruments into players, so a score doesn't sound like MIDI.

  B = Bus(song, 'brass', room=.3, post=fn)     # a mix bus inside a stem; every bus has its own hall send and its own processing
  B.hold('horn', 50, beat, dur, dyn, players=4)    # sustained section: dyn is 0..1 or a curve [(0, .3), (1, .9)], which crossfades the recorded dynamic layers
  B.spic(50, beat, dyn)                            # short cello stroke, round robin, tail damped
  B.gm(52, 62, beat, dur, dyn)                     # General MIDI voice, detuned copies
  B.hit('taiko', beat, dyn, players=4)             # drums: taiko, bigdrum, timp, snare, crash, rev, wood
  B.glide('violins', 74, 73, beat, dur, dyn)       # sliding note
render(songs, ...) writes a set whose sections run into each other: the tail of each one rings into the start of the next."""
from orch import *
from orch import _gm, _raw, _pitched
import orch
from math import pi
amp = lambda d, r=24: 10 ** ((np.asarray(d, 'float64') - 1) * r / 20)
def curve(d, n):
    if np.isscalar(d): return np.full(n, float(d))
    return np.interp(np.linspace(0, 1, n), [a for a, _ in d], [b for _, b in d])
@lru_cache(None)
def meta(path):  # (where the note really starts, level of its body), so every sample speaks on time and at the same loudness
    m = _raw(path).mean(1); e = np.sqrt(np.convolve(m ** 2, np.ones(441) / 441, 'same')); pk = e[:SR].max()
    return int(np.argmax(e > .3 * pk)), float(np.sqrt((m[int(.12 * SR):int(1.2 * SR)] ** 2).mean()) + 1e-9), float(np.abs(m[:SR]).max())
def zone(inst, p, rng, k=0):  # the k-th nearest recorded pitch, as { layer: [paths] }
    z = zones(inst); ps = sorted({a for a, _, _ in z}, key=lambda a: abs(a - p)); full = max(b for _, b, _ in z)
    ps = [a for a in ps if max(b for q, b, _ in z if q == a) >= min(3, full)] or ps; a = ps[min(k, len(ps) - 1)]
    if abs(a - p) > 5: a = ps[0]
    o = {}
    for q, b, f in z:
        if q == a: o.setdefault(b, []).append(f)
    return a, [o[b] for b in sorted(o)]
def fades(y, a, r):
    a, r = max(8, min(len(y) // 2, int(a * SR))), max(8, min(len(y) // 2, int(r * SR))); y[:a] *= np.sin(np.linspace(0, pi / 2, a))[:, None]; y[-r:] *= np.cos(np.linspace(0, pi / 2, r))[:, None] ** 1.4; return y
class Bus(orch.Stem):
    def __init__(s, song, stem, room=.25, post=None, gain=1.):
        super().__init__(song, stem, room); s.post, s.g = post, gain; s.last = {}; song.buses.append(s)
    def at(s, y, beat, gain, pan, human):  # places audio; a start before the loop's first beat wraps to its end
        t = beat * s.song.spb + (np.clip(s.song.rng.randn(), -2, 2) * human if human else 0); i = int(round(t * SR))
        if i < 0: i = 0 if beat <= 0.001 else i
        s.audio(y, max(0, i) / SR / s.song.spb, gain, pan)
    def hold(s, inst, p, beat, dur, dyn=.7, players=3, gain=1., pan=0., width=.35, att=.03, rel=.16, human=.009, detune=.05):
        p = midi(p); r = s.song.rng; n = int((dur * s.song.spb + rel) * SR); d = curve(dyn, n)
        for k in range(players):
            a, L = zone(inst, p, r, k % 2 if players > 1 else 0); out = np.zeros((n, 2)); x = np.clip(d, 0, .999) * (len(L) - 1) if len(L) > 1 else np.zeros(n)
            for j, fs in enumerate(L):
                w = np.clip(1 - np.abs(x - j), 0, 1)
                if w.max() < .02: continue
                f = fs[r.randint(len(fs))]; on, lv, _ = meta(f); sh = round(p - a + r.uniform(-detune, detune), 2); y = _pitched(f, sh); on = int(max(0, on - .02 * SR) / 2 ** (sh / 12)); y = y[on:on + n]
                m = len(y)
                if m < n: t = min(m, int(.5 * SR)); y = np.concatenate([y[:m - t], y[m - t:] * np.linspace(1, 0, t)[:, None]])
                out[:m] += y * (np.sqrt(w[:m]) / lv * .1)[:, None]
            s.at(fades(out * amp(d)[:, None], att, rel), beat, gain / np.sqrt(players), np.clip(pan + (k / max(1, players - 1) - .5) * width, -1, 1), human if k else human * .5)
    def spic(s, p, beat, dyn=.7, gain=1., pan=-.15, ring=.17, human=.006, players=1, width=.3):
        p = midi(p); r = s.song.rng
        for k in range(players):
            a, L = zone('cello_spic', p, r, (k + r.randint(2)) % 2); fs = L[1 if dyn > .42 else 0]; f = fs[s.last.get(p, 0) % len(fs)]; s.last[p] = s.last.get(p, r.randint(2)) + 1
            on, _, pk = meta(f); sh = round(p - a + r.choice([-.04, 0, .04]), 2); y = _pitched(f, sh); on = int(max(0, on - .012 * SR) / 2 ** (sh / 12)); n = int((ring + .22) * SR); y = y[on:on + n].astype('float64') / pk * .32
            t = np.arange(len(y)) / SR; y *= (np.exp(-np.clip(t - ring * .55, 0, 9) / (ring * .45)))[:, None]; s.at(fades(y, .004, .03), beat, gain * amp(dyn, 20) * r.uniform(.93, 1.07) / np.sqrt(players), pan + (k / max(1, players - 1) - .5) * width, human)
    def gm(s, prog, p, beat, dur, dyn=.7, gain=1., pan=0., voices=2, width=.5, att=.03, rel=.25, human=.008, det=.07):
        p = midi(p); n = int((dur * s.song.spb + rel) * SR); d = curve(dyn, n); vel = int(np.clip(round(float(d.max()) * 120 / 12) * 12, 24, 120))
        y0 = _gm(str(prog), int(p), vel, round(max(.1, dur * s.song.spb + rel), 2)); lv = np.sqrt((y0[int(.1 * SR):int(1.2 * SR)] ** 2).mean()) + 1e-9
        for k in range(voices):
            y = y0 if k == 0 else soxr.resample(y0, SR * 2 ** ((k * det * (-1) ** k) / 12), SR); y = y[:n]; y = y * (amp(d[:len(y)]) / lv * .1)[:, None]
            s.at(fades(y, att, rel), beat, gain / np.sqrt(voices), np.clip(pan + (k / max(1, voices - 1) - .5) * width, -1, 1), human)
    def glide(s, inst, p0, p1, beat, dur, dyn=.5, gain=1., pan=0., att=.6, rel=.9, bend=1.6, wob=.0):
        r = s.song.rng; p0, p1 = midi(p0), midi(p1); a, L = zone(inst, (p0 + p1) / 2, r); f = L[min(len(L) - 1, int(np.max(curve(dyn, 9)) * len(L)))][0]; on, lv, _ = meta(f); y = _raw(f)[on:]; n = int((dur * s.song.spb + rel) * SR); u = np.linspace(0, 1, n)
        sem = p0 + (p1 - p0) * u ** bend - a + wob * np.sin(2 * pi * np.cumsum(.6 + .5 * u) / SR); pos = np.cumsum(2 ** (sem / 12)); m = int(np.searchsorted(pos, len(y) - 2)); pos = pos[:m]
        o = np.stack([np.interp(pos, np.arange(len(y)), y[:, c]) for c in (0, 1)], 1) * (amp(curve(dyn, n)[:m]) / lv * .1)[:, None]; s.at(fades(o, att, rel), beat, gain, pan, 0)
    def hit(s, kind, beat, dyn=.8, gain=1., pan=0., players=1, p=None, human=.006, width=.6, skin=0.):
        r = s.song.rng
        for k in range(players):
            v = float(np.clip(dyn * r.uniform(.93, 1.05), .05, 1)); q = int(np.clip(round(v * 10) * 12, 24, 120))
            if kind == 'taiko': key = int(r.choice([43, 45, 47, 48, 50])); y = _gm('116', key, q, .5); y = _pk(y, (p or -4) + (k % 3) * -1.3 + r.choice([-.3, 0, .3]), key, q)
            elif kind == 'bigdrum': fs = [f for _, _, f in zones('bassdrum') if ('_mp_' in f) == (v < .5)]; f = fs[r.randint(len(fs))]; y = _pitched(f, p or -1) / (meta(f)[2] * 2) ; y = y[:int(1.6 * SR)] * np.exp(-np.arange(min(len(y), int(1.6 * SR))) / SR / .45)[:, None]
            elif kind == 'timp': pp = midi(p); z = sorted(zones('timpani'), key=lambda c: abs(c[0] - pp))[:2]; a, _, f = z[r.randint(2)]; y = _pitched(f, round(pp - a, 2))[:int(1.8 * SR)] / (meta(f)[2] * 2); y = y * np.exp(-np.arange(len(y)) / SR / .7)[:, None]
            elif kind == 'snare': y = _pk(_gm('drum', int(r.choice([38, 40, 38])), q, .4), r.uniform(-2.4, -1.6), 0, q)
            elif kind == 'crash': y = _pk(_gm('drum', int(r.choice([49, 57])), q, 3.), -3, 0, q)
            elif kind == 'rev': y = _pk(_gm('119', 60, q, 2.), -2, 0, q)
            elif kind == 'wood': z = zones(p or 'woodblock'); f = z[r.randint(len(z))][2]; y = _pitched(f, round(float(r.choice([-17, -15, -12, -10])), 1)) / (meta(f)[2] * 2)
            if skin:  # the soundfont's taiko is only a body: a real drum, struck hard and tuned up, gives it the skin, and a stick gives it the edge
                fs = [f for _, _, f in zones('bassdrum') if ('_mp_' in f) == (v < .35)]; f = fs[r.randint(len(fs))]; d = _pitched(f, round((p or -4) + 9 + float(r.choice([-1, -.4, .3, 1])), 1))[:int(.6 * SR)] / (meta(f)[2] * 2)
                d = d * np.exp(-np.arange(len(d)) / SR / .1)[:, None] * skin; n = min(len(d), len(y)); y = y.copy(); y[:n] += d[:n]
                k_ = _stick(int(r.randint(6))); y[:len(k_)] += k_[:len(y)] * skin * .5 * v ** 2
            s.at(y[:len(y)], beat, gain * amp(v, 26) / players ** .6, np.clip(pan + (k / max(1, players - 1) - .5) * width, -1, 1) if players > 1 else pan, human * (1.4 if k else 1))
    def pat(s, kind, bar, steps, gain=1., lift=1., **k):  # sixteenths: X accent, x strong, o medium, g ghost
        for i, c in enumerate(steps):
            if c in DY: s.hit(kind, bar * 4 + i / 4, DY[c] * lift, gain, **k)
    def roll(s, kind, beat, dur, d0, d1, gain=1., div=8, **k):
        n = int(dur * div)
        for i in range(n): s.hit(kind, beat + i / div, d0 + (d1 - d0) * (i / n) ** 1.5, gain, human=.007, **k)
    def out(s): 
        if s.post: s.buf = s.post(s.buf).astype('float32')
        y = s.buf
        if s.room: y = y + fftconvolve(y, hall(), axes=0)[:len(y)].astype('float32') * s.room
        return y * s.g
DY = {'X': 1., 'x': .8, 'o': .6, 'g': .38}
@lru_cache(None)
def _stick(i):  # the click of wood on hide, six takes
    r = np.random.RandomState(70 + i); t = np.arange(int(.07 * SR)) / SR; y = filt(r.randn(len(t))[:, None], 'bandpass', (900 + 90 * i, 4200))[:, 0] * np.exp(-t / .006) * .5
    y += (np.sin(2 * pi * (610 + 37 * i) * t) * .3 + np.sin(2 * pi * (1130 + 61 * i) * t) * .2) * np.exp(-t / .014); return np.repeat((y * np.minimum(1, t / .0008))[:, None], 2, 1).astype('float32')
def _pk(y, sh, *_):
    y = y if abs(sh) < .02 else soxr.resample(y, SR * 2 ** (round(sh, 1) / 12), SR); m = np.abs(y).max() or 1; on = int(np.argmax(np.abs(y).max(1) > .04 * m)); return y[max(0, on - 40):] / m * .5
# ---- processing
def eq(y, hp=None, lp=None, bells=()):
    if hp: y = filt(y, 'highpass', hp)
    if lp: y = filt(y, 'lowpass', lp)
    for f, db, q in bells:  # RBJ peaking filter
        A = 10 ** (db / 40); w = 2 * pi * f / SR; al = np.sin(w) / 2 / q; b = np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]); a = np.array([1 + al / A, -2 * np.cos(w), 1 - al / A]); y = sosfilt(np.concatenate([b, a])[None] / a[0], y, axis=0)
    return y
def soft(y, drive=1.5, top=.8): return np.tanh(y * drive / top) * top / drive ** .6
def norm(y, rms=.1): return y / (np.sqrt((y ** 2).mean()) + 1e-9) * rms
# ---- synthesis
def pulse_note(f, sec, cut=420, sub=.6, det=.004):  # low plucked synth: two saws and a sine under a closing filter
    n = int((sec + .08) * SR); t = np.arange(n) / SR; k = np.arange(1, 13)[:, None]
    fc = cut * (.35 + .65 * np.exp(-t / .09)); y = np.zeros(n)
    for d in (1 - det, 1 + det):
        h = k * f * d; y += (np.sin(2 * pi * h * t) / k / (1 + (h / fc) ** 4)).sum(0)
    y = y * .35 + np.sin(2 * pi * f * t) * sub; e = np.minimum(1, t / .004) * np.exp(-t / max(.08, sec * .9)); e[-int(.05 * SR):] *= np.linspace(1, 0, int(.05 * SR)); return (y * e * .3).astype('float32')
def slow(rng, n, rate): m = max(4, int(n / SR * rate) + 3); return np.interp(np.linspace(0, m - 1.001, n), np.arange(m), rng.uniform(0, 1, m))
def throat(sec, f, rng, rough=27, open_=.5):  # the hive breathing: a rough low voice whose mouth opens and closes
    n = int(sec * SR); t = np.arange(n) / SR; ph = np.cumsum(f * (1 + .05 * (slow(rng, n, .9) - .5) + .012 * (slow(rng, n, 9) - .5))) / SR
    saw = 2 * (ph % 1) - 1; rat = np.cumsum(rough * (.75 + .5 * slow(rng, n, 1.2))) / SR; src = saw * (.45 + .55 * np.exp(-6 * (rat % 1))) + rng.randn(n) * .05
    ws = [slow(rng, n, .8) ** 2 for _ in range(3)]; y = sum(filt(src[:, None], 'bandpass', (a, b))[:, 0] * w for (a, b), w in zip([(110, 240), (260, 460), (520, 820)], [ws[0] + .4, ws[1], ws[2] * open_]))
    return norm(y * np.sin(pi * np.linspace(0, 1, n)) ** 1.5)
def air(sec, rng, lo=180, hi=900):  # a long outward breath
    n = int(sec * SR); y = np.stack([filt(rng.randn(n)[:, None], 'bandpass', (lo, hi))[:, 0] for _ in (0, 1)], 1); return norm(y * (np.sin(pi * np.linspace(0, 1, n) ** 1.4) ** 2 * (.5 + slow(rng, n, 2)))[:, None])
def boom(f0=78, f1=41, sec=1.1): n = int(sec * SR); t = np.arange(n) / SR; return (np.sin(2 * pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / .05)) / SR) * np.exp(-t / .32) * np.minimum(1, t / .003) * .5).astype('float32')
class Score(orch.Song):
    def __init__(s, *a, **k): super().__init__(*a, **k); s.buses = []
def limit(y, ceil, look=.004, rel=.09):  # look-ahead limiter on a loop
    n = len(y); k = int(look * SR); from_ = np.concatenate([y[-SR:], y, y[:SR]]); pk = np.abs(from_).max(1); from scipy.ndimage import maximum_filter1d, uniform_filter1d
    g = np.minimum(1, ceil / np.maximum(maximum_filter1d(pk, 2 * k + 1), 1e-9)); g = -maximum_filter1d(-g, int(rel * SR) | 1); g = uniform_filter1d(g, int(rel * SR) | 1); g = np.minimum(g, ceil / np.maximum(maximum_filter1d(pk, 3), 1e-9)); return (from_ * uniform_filter1d(g, 2 * k + 1)[:, None])[SR:SR + n]
def chain(songs):
    """{ section: { stem: loop } } with the ringing tail of every section laid over the start of the next one (a -> b -> c -> a)"""
    raw = {}
    for k, s in songs.items():
        o = {}
        for b in s.buses: o[b.name] = o.get(b.name, 0) + b.out()
        raw[k] = o
    ks = list(songs); out = {}
    for i, k in enumerate(ks):
        n = songs[k].n; prev = raw[ks[i - 1]]; out[k] = {}
        for st, y in raw[k].items(): z = y[:n].copy(); t = prev[st][n:].copy(); own = y[n:]; m = int(.04 * SR); w = np.linspace(1, 0, m)[:, None]; t[:m] = t[:m] * (1 - w) + own[:m] * w; z[:len(t)] += t[:n]; out[k][st] = z
    return out
def lufs(y): return pyloudnorm.Meter(SR).integrated_loudness(y)
