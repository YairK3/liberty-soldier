#!/usr/bin/env python3
"""Impulse responses for the three places of js/01e-mix.js: python3 tools/sound/ir.py  ->  sounds/ir_open|canyon|base.ogg (stereo).
Modelled, not recorded: a few discrete echoes (each smeared by a rough surface and darkened by the air on its way) over a diffuse
tail whose treble dies faster than its bass. The direct sound is left out, the game plays that itself."""
import os, subprocess, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR, OUT = 44100, os.path.join(os.path.dirname(__file__), '..', '..', 'sounds')
rng = np.random.default_rng(7)
BANDS = [(90, 250), (250, 700), (700, 1800), (1800, 4500), (4500, 11000)]

def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f): return sosfilt(butter(1, f, fs=SR, output='sos'), x)

def tail(sec, rt, start, build, tilt):
    """diffuse part: rt = seconds to -60 dB per band, build = how slowly it swells in, tilt = level per band"""
    n = int(sec * SR); t = np.arange(n) / SR; out = np.zeros((2, n))
    for (lo, hi), r, g in zip(BANDS, rt, tilt):
        env = np.where(t < start, 0, (1 - np.exp(-(t - start).clip(0) / build)) * 10 ** (-3 * (t - start).clip(0) / r))
        common = rng.standard_normal(n)
        for c in (0, 1):
            x = bp(common * .45 + rng.standard_normal(n) * .9, lo, hi); out[c] += x / np.sqrt(np.mean(x ** 2)) * env * g
    return out

def echo(out, at, gain, pan, smear, cut):
    """one echo: a short burst of noise (rough rock) at `at` seconds, pan -1..1"""
    n = int(smear * 6 * SR); t = np.arange(n) / SR
    for c, g in ((0, np.cos((pan + 1) * np.pi / 4)), (1, np.sin((pan + 1) * np.pi / 4))):
        x = lp(rng.standard_normal(n), cut) * np.exp(-t / smear) * (1 - np.exp(-t / .0015)); x /= np.sqrt(np.sum(x ** 2)); i = int((at + rng.uniform(0, .0012)) * SR)
        m = min(n, out.shape[1] - i); out[c, i:i + m] += x[:m] * gain * g

def norm(x): return x / np.sqrt(np.sum(x ** 2) / 2)

def save(name, x):
    n = x.shape[1]; f = int(.12 * SR); x[:, -f:] *= np.linspace(1, 0, f) ** 2
    x = x / np.abs(x).max() * .8; wav = '/tmp/ir.wav'; sf.write(wav, x.T, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libvorbis', '-q:a', '3', os.path.join(OUT, name + '.ogg')], check=True); print(name, round(n / SR, 2), 's')

# a wide plain: hardly any early sound, a few far, dark returns and a long thin tail
x = norm(tail(1.9, [2.4, 1.9, 1.3, .8, .4], .045, .10, [.5, .8, .8, .5, .25])) * .8
for a, g, p, s, c in [(.071, .30, -.6, .006, 3800), (.118, .26, .7, .009, 3000), (.204, .30, -.2, .016, 2300), (.337, .24, .5, .022, 1700), (.52, .20, -.7, .03, 1200), (.83, .12, .3, .045, 900)]: echo(x, a, g, p, s, c)
save('ir_open', x)
# between cliffs: strong slaps bouncing from wall to wall, a dense and longer tail
x = norm(tail(2.3, [2.6, 2.4, 1.9, 1.2, .6], .02, .05, [.6, .9, 1, .7, .35])) * .8
for k in range(7): echo(x, .043 + k * .083 + rng.uniform(-.006, .006), .62 * .72 ** k, -.8 if k % 2 else .8, .004 + k * .003, 5200 * .8 ** k)
for a, g in [(.31, .22), (.47, .17), (.71, .12)]: echo(x, a, g, rng.uniform(-.4, .4), .03, 1500)
save('ir_canyon', x)
# close to big rocks and structures: quick reflections, short and fairly bright
x = norm(tail(.95, [.9, .85, .75, .6, .4], .008, .012, [.5, .8, 1, .9, .5])) * .7
for a, g, p in [(.011, .4, .6), (.017, .36, -.7), (.026, .32, .2), (.034, .26, -.4), (.049, .2, .8), (.066, .16, -.8)]: echo(x, a, g, p, .002, 7000)
save('ir_base', x)
