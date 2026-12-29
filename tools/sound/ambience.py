# Builds sounds/amb/ from CC0 field recordings: python3 -I tools/sound/ambience.py <dir with the downloads> [name part ...]
# Sources (freesound id = file name): assets/credits/sounds-ambience.md; fetch them with tools/sound/fsget.sh.
# BEDS: stereo (or mono for places) loops of a few layers, each layer pitched (rate), filtered and set to a loudness (lv, dB K-weighted); the seam is an
# equal-power crossfade. SPOTS: single far-off events, mono, cut out of longer recordings, with the hiss between them pushed down.
import sys, os, subprocess, numpy as np
from scipy.signal import lfilter, butter, sosfilt, fftconvolve
SR = 44100; here = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(here, '..', '..', 'sounds', 'amb')
src, only = sys.argv[1], sys.argv[2:]; os.makedirs(OUT, exist_ok=True)

def read(i, ss, sec, rate, ch):
    p = next(os.path.join(src, i + e) for e in ('.ogg', '.mp3') if os.path.exists(os.path.join(src, i + e)))
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(ss), '-t', str(sec * rate + .2), '-i', p, '-af', f'aresample={SR},asetrate={int(SR*rate)},aresample={SR}',
        '-ac', str(ch), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(r, np.float32).reshape(-1, ch).astype(np.float64); n = int(sec * SR)
    if len(x) < n - SR * .3: print(f'  short: {i} {len(x)/SR:.1f} of {sec} s')
    return np.pad(x[:n], ((0, n - len(x[:n])), (0, 0)))
def flt(x, hp=0, lp=0, order=2):
    if hp: x = sosfilt(butter(order, hp, 'hp', fs=SR, output='sos'), x, 0)
    if lp and lp < SR / 2: x = sosfilt(butter(order, lp, 'lp', fs=SR, output='sos'), x, 0)
    return x
def loud(x): # ungated BS.1770 loudness
    y = lfilter([1.5308, -2.6510, 1.1690], [1, -1.6636, .7125], x, 0); y = lfilter([1, -2, 1], [1, -1.9891, .98912], y, 0)
    return -.691 + 10 * np.log10((y ** 2).mean(0).sum() + 1e-12)
def limit(x, top): # soft peaks only, so a single pop doesn't set the level of the whole bed
    k = top * .6; a = np.abs(x); return np.where(a > k, np.sign(x) * (k + (top - k) * np.tanh((a - k) / (top - k))), x)
def even(x, amt, win=1.5): # hold back the strongest gusts of a wind: amt 0..1
    n = int(win * SR); e = np.sqrt(np.maximum(fftconvolve((x ** 2).mean(1), np.hanning(n) / np.hanning(n).sum(), 'same'), 0) + 1e-10)
    return x * ((np.median(e) / e) ** amt)[:, None]
def save(name, x, q):
    ch = x.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), os.path.join(OUT, name + '.ogg')],
        input=x.astype(np.float32).tobytes(), check=True)

X = 4 # seconds of crossfade at the seam
def bed(name, sec, layers, ch=2, lv=-24, q=3):
    n, m = int(sec * SR), X * SR; mix = np.zeros((n + m, ch))
    for d in layers:
        x = flt(read(d['i'], d['at'], sec + X, d.get('rate', 1), ch), d.get('hp', 0), d.get('lp', 0), d.get('o', 2))
        if d.get('even'): x = even(x, d['even'])
        if d.get('throb'): t = np.arange(len(x)) / SR; T = d['throb']; x *= (.25 + .75 * np.exp(-((t % T) / T * 4.2)) + .45 * np.exp(-(((t - .28 * T) % T) / T * 6)))[:, None]
        if d.get('flip') and ch == 2: x = x[:, ::-1]
        x *= 10 ** ((d['lv'] - loud(x)) / 20); mix += limit(x, 10 ** ((d['lv'] + 20) / 20))
    f = np.linspace(0, np.pi / 2, m)[:, None]; y = mix[:n].copy(); y[:m] = mix[:m] * np.sin(f) + mix[n:] * np.cos(f)
    y = limit(y * 10 ** ((lv - loud(y)) / 20), .8); save(name, y, q)
    print(f'{name:14} {sec} s x{ch}  {loud(y):6.1f} LUFS  peak {np.abs(y).max():.2f}  centroid {cent(y):5.0f} Hz')
def cent(x): s = np.abs(np.fft.rfft(x[:, 0])) ** 2; return (s * np.fft.rfftfreq(len(x), 1 / SR)).sum() / s.sum()
def spot(group, takes, q=2):
    for k, (i, at, sec, rate, o) in enumerate(takes):
        x = flt(read(i, at, sec / rate, rate, 1), o.get('hp', 60), o.get('lp', 0)); n = len(x)
        e = fftconvolve(np.abs(x[:, 0]), np.hanning(2200) / 1100, 'same'); th = e.max() * 10 ** (-o.get('gate', 22) / 20); x *= (np.minimum(1, e / th) ** 1.6)[:, None]
        on = np.argmax(np.abs(x[:, 0]) > np.abs(x).max() * .02); x = x[max(0, on - 200):]
        a, b = int(o.get('in', .01) * SR), int(min(o.get('out', .6), len(x) / SR * .6) * SR); x[:a] *= np.linspace(0, 1, a)[:, None]; x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b))[:, None]
        x *= 10 ** ((o.get('lv', -20) - loud(x)) / 20); x = limit(x, .75); save(f'{group}_{k}', x, q)
        print(f'{group}_{k:<8} {len(x)/SR:.1f} s  {loud(x):6.1f} LUFS  peak {np.abs(x).max():.2f}  centroid {cent(x):5.0f} Hz')

L = lambda i, at, lv, **o: dict(i=i, at=at, lv=lv, **o)
BEDS = {
    # hive world: insects slowed to half and a third of their pitch, a wet ground, thick still air
    'hive-day': (28, [L('328293', 60, -27, rate=.5, hp=700), L('328293', 170, -33, rate=.27, hp=500, flip=1), L('695997', 5, -33, rate=.7, lp=500), L('352904', 0, -37, rate=.42, hp=300, lp=3500), L('142335', 20, -36, lp=350)]),
    'hive-night': (28, [L('328309', 40, -29, rate=.42, hp=600), L('260205', 4, -33, rate=.45, hp=140, lp=2600, even=.6), L('328293', 220, -35, rate=.2, hp=400), L('695997', 20, -33, rate=.55, lp=400), L('142335', 60, -37, lp=300)]),
    # ash world: the crater rim of Mount Yasur under a dry desert wind
    'ash-day': (28, [L('146914', 100, -28, rate=.85, hp=70, lp=2600, even=.5), L('661147', 60, -31, rate=.8, lp=500, even=.6), L('414767', 5, -38, rate=.7, hp=1200)]),
    'ash-night': (28, [L('145777', 40, -28, rate=.8, hp=90, even=.5), L('661147', 200, -30, rate=.65, lp=400, even=.6), L('444920', 10, -39, rate=.6, hp=900)]),
    # frost world: open wind over snow, the lake ice under it
    'frost-day': (28, [L('473815', 98, -28, hp=140, even=.4), L('142335', 70, -31, rate=1.25, hp=200, even=.4)]),
    'frost-night': (28, [L('719561', 50, -29, rate=.7, hp=120, even=.5), L('473815', 140, -32, rate=.8, hp=100, lp=1500, even=.4)]),
    # weather
    'fog': (20, [L('142335', 30, -26, rate=.8, lp=320), L('414143', 10, -35, rate=.7, hp=300, lp=2600)]),
    'blizzard': (18, [L('876000', 5, -26, hp=80, even=.4), L('473815', 70, -29, rate=1.3, hp=500), L('468209', 0, -33, rate=.72, hp=200)]),
    'ashstorm': (18, [L('146914', 8, -25, hp=60, even=.3), L('876000', 100, -28, rate=.8, even=.3), L('414767', 10, -39, hp=2500)]),
    'duststorm': (18, [L('876000', 60, -26, rate=1.15, hp=100, even=.4), L('146914', 100, -27, rate=1.2, hp=300), L('673489', 60, -37, rate=1.3, hp=3000)]),
    'ion': (18, [L('453444', 1, -33, rate=.7, lp=1200), L('362975', 2, -40, rate=.4, hp=500), L('876000', 160, -27, rate=.8, lp=1800, even=.5)]),
    'rain': (18, [L('673489', 4, -25, hp=120), L('414767', 20, -36, rate=1.3, hp=2000)]),
    'heat': (12, [L('328293', 100, -30, rate=.36, hp=2200), L('386560', 5, -32, lp=220)], dict(ch=1)),
    # places
    'brood': (13, [L('695997', 6, -25, rate=.55, lp=520, throb=1.3), L('352904', 0, -34, rate=.8, hp=250, lp=2600), L('260205', 15, -37, rate=.3, lp=900)], dict(ch=1)),
    'works': (12, [L('209218', 50, -26, rate=.8, hp=60), L('274549', 0, -28, rate=.8, lp=1800), L('588362', 20, -31, lp=700)], dict(ch=1)),
    'lava': (12, [L('474851', 4, -26, hp=50), L('414767', 30, -37, rate=.8, hp=1500)], dict(ch=1)),
    'acid': (12, [L('352904', 0, -26, rate=.9, hp=180)], dict(ch=1)),
    'maw': (12, [L('695997', 28, -27, rate=.36, lp=400), L('468209', 0, -30, rate=.7, hp=100, lp=700)], dict(ch=1)),
    'hum': (12, [L('453444', 4, -27, rate=1.3), L('211683', 10, -34, hp=1500)], dict(ch=1)),
    'whirl': (12, [L('386560', 20, -25, rate=.9, hp=90), L('876000', 150, -27, rate=1.3, hp=150)], dict(ch=1)),
    # the bridge of the ship, under the menus
    'ship': (20, [L('537705', 0, -28, rate=.75, lp=420), L('211683', 8, -30, rate=.8, lp=700)]),
}
SPOTS = { # group: (source, from, seconds, pitch, options)
    'howl': [('232748', .8, 1.9, .55, {}), ('232748', 25.1, 2.3, .5, {}), ('232748', 55, 1.9, .6, {}), ('232748', 69, 1.8, .5, {})],
    'toad': [('260205', 15.5, 1.9, .42, dict(hp=150)), ('260205', 33.5, 1.6, .38, dict(hp=150)), ('260205', 47.4, 1.6, .45, dict(hp=150))],
    'hoot': [('260205', 120, 3, .5, dict(hp=300)), ('260205', 134.2, 2, .42, dict(hp=300)), ('260205', 93.4, 2.5, .55, dict(hp=300))],
    'bellow': [('503682', 1.2, 1.5, .5, dict(hp=150)), ('503682', 3.2, 3.1, .6, dict(hp=150)), ('503682', 12.6, 1, .42, dict(hp=150))],
    'shriek': [('518135', 3.1, 1.2, .5, dict(hp=500)), ('518135', 14, 1.1, .42, dict(hp=500)), ('518135', 34.1, 1.2, .55, dict(hp=500))],
    'rasp': [('701180', 15.4, .8, .4, dict(hp=700)), ('701180', 30.4, .7, .36, dict(hp=700)), ('701180', 35.5, .7, .4, dict(hp=700)), ('701180', 43.2, .5, .33, dict(hp=700))],
    'gurgle': [('695997', 3.9, 1.7, .6, dict(lp=900)), ('695997', 23.2, 1.6, .7, dict(lp=900)), ('695997', 45, 2, .65, dict(lp=900))],
    'squelch': [('433835', 0, 2, .6, {}), ('433835', 0, 2, .42, {}), ('352904', 3, 1.6, .55, dict(hp=250)), ('352904', 9, 1.6, .5, dict(hp=250))],
    'eruption': [('661147', 8.2, 4.5, .8, dict(lp=2200, out=2)), ('661147', 53.4, 3.5, .7, dict(lp=2200, out=2)), ('661147', 142, 2.6, .6, dict(lp=2200, out=2)), ('661147', 357, 2.8, .7, dict(lp=2200, out=2))],
    'creak': [('802691', 3.8, 2.2, .45, {}), ('802691', 11, 1.8, .38, {}), ('802691', 18.2, 2, .5, {}), ('52603', .8, 2, .5, {})],
    'rockfall': [('381645', .2, 3.6, .85, dict(out=1)), ('381645', 8.7, 3.6, .8, dict(out=1)), ('381645', 20, 3.2, .75, dict(out=1)), ('381645', 27.9, 2.9, .85, dict(out=1))],
    'pebbles': [('389303', .1, 1.2, .8, {}), ('389303', 1.3, 1.5, .75, {}), ('389303', 7, 1.2, .7, {})],
    'moan': [('527845', 0, 1.6, .42, dict(hp=80, lp=1500, out=1.2)), ('527845', 0, 1.6, .33, dict(hp=80, lp=1200, out=1.2)), ('503682', 3.2, 2, .36, dict(hp=100, lp=1500, out=1.2))],
    'windhowl': [('468209', 3.4, 2, .7, {'in': .7, 'out': 1.2, 'gate': 40}), ('468209', 8.9, 2.6, .65, {'in': 1, 'out': 1.4, 'gate': 40}), ('468209', 13, 2.4, .7, {'in': 1, 'out': 1.4, 'gate': 40})],
    'iceboom': [('425489', 43.7, .9, .45, dict(lp=1400, gate=18)), ('425489', 55.9, .9, .5, dict(lp=1400, gate=18)), ('425489', 98.6, .9, .4, dict(lp=1400, gate=18)), ('271008', 73.5, 1.1, .6, dict(lp=2500))],
    'calving': [('271008', 11.3, 5, .85, dict(out=2)), ('271008', 11.3, 4, .65, dict(lp=1800, out=2.5))],
    'groan': [('213578', 3, 1.9, .5, {}), ('213578', 5.2, 2.1, .42, {}), ('213578', 12.2, 2.1, .5, {}), ('213578', 15, 2, .45, {}), ('213578', 27.5, 1.5, .4, {})],
    'icecrack': [('213578', 73.5, 1.3, .7, dict(hp=200)), ('213578', 77.2, 1.2, .65, dict(hp=200)), ('213578', 81.9, 1, .6, dict(hp=200)), ('213578', 84.1, .7, .6, dict(hp=200))],
    'slump': [('381645', 8.7, 2.8, .6, dict(lp=1100, out=1.4)), ('381645', 27.9, 2.4, .6, dict(lp=1100, out=1.4))],
    'thunder': [('505113', .4, 5, .85, dict(out=2.5, gate=30)), ('534023', .4, 5, .85, dict(out=2.5, gate=30)), ('195522', 5.4, 5.2, .9, dict(out=2.5, gate=30, lp=1500)), ('367702', 2, 5.5, .9, dict(out=3, gate=30))],
    'quake': [('661147', 180.5, 4, .6, dict(lp=170, out=2.5, hp=28, gate=40, **{'in': .4}))],
    'steam': [('542585', 7, 1.9, 1.1, dict(gate=40, **{'in': .5, 'out': .2})), ('542585', 13.2, 1.9, .95, dict(gate=40, **{'in': .5, 'out': .2}))],
    'geyser': [('542585', .3, 2.4, .7, dict(gate=40, out=1.6)), ('542585', 19, 2.4, .6, dict(gate=40, out=1.6))],
}
if __name__ == '__main__':
    want = lambda n: not only or any(o in n for o in only)
    for n, (sec, ly, *o) in BEDS.items():
        if want(n): bed(n, sec, ly, **(o[0] if o else {}))
    for n, t in SPOTS.items():
        if want(n): spot(n, t)
