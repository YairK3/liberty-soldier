# Builds every enemy sound (sounds/fo_*.ogg) from CC0 recordings: python3 -I tools/sound/foes.py <dir with freesound downloads, <id>.ogg> <repo>/sounds [group,...]
# Get the recordings with tools/sound/fsget.sh; ids, authors and pages are in assets/credits/sounds-foes.md. Repeatable: fixed random seed per group.
# One line per group in the table G below: a list of takes, each a small expression made of cut / layer / bend / filters. Every take ends at the same
# loudness (loudest 120 ms = -14 dBFS, like the older el_* files), so volumes in js/01f-foes.js compare directly. Prints the table of what it made.
import subprocess, sys, os, zlib, numpy as np
from scipy.signal import butter, sosfilt
SR = 44100; RAW, OUT = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
CACHE, USED, R = {}, {}, np.random.default_rng(1); CUR = ''
def load(k):
    if k not in CACHE:
        f = os.path.join(RAW if str(k).isdigit() else OUT, f'{k}.ogg')
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        CACHE[k] = np.frombuffer(b, np.float32).astype(np.float64)
    USED.setdefault(str(k), set()).add(CUR); return CACHE[k]
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return lp(hp(x, a, o), b, o)
def bend(x, r0, r1=None): # play at speed r0, sliding to r1
    r1 = r0 if r1 is None else r1; m = max(r0, r1)
    if m > 1.05: x = lp(x, SR * .46 / m, 4)
    n = int(len(x) / ((r0 + r1) / 2)); p = np.cumsum(np.linspace(r0, r1, n)); return np.interp(p, np.arange(len(x)), x, right=0)
def env(x, a=.004, r=.08): # fade in / out, seconds
    x = x.copy(); n = min(len(x), max(1, int(a * SR))); x[:n] *= np.linspace(0, 1, n); m = min(len(x), max(1, int(r * SR))); x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def cut(k, a, d, r=1, r1=None, at=.004, rel=.08): # d seconds of recording k from second a, at speed r (sliding to r1)
    x = load(k); return env(norm(bend(x[int(a * SR):int((a + d) * SR)], r, r1)), at, rel)
def whole(k, r=1, r1=None): x = load(k); return cut(k, 0, len(x) / SR, r, r1, .001, .03)
def rms(x, w=.12):
    n = int(w * SR); x = np.pad(x, (0, max(1, n - len(x) + 1))); c = np.cumsum(np.r_[0, x * x]); return np.sqrt(((c[n:] - c[:-n]) / n).max() + 1e-12)
def norm(x): return x * .2 / rms(x)
def sat(x, k=2): x = norm(x); return np.tanh(x * k * 2) / (k * 2) * 2 # rounds peaks and adds overtones, so low voices carry on small speakers
def swell(x, p=1.5): return x * np.linspace(.12, 1, len(x)) ** p # grows to its end: a wind-up
def fall(x, t): return x * np.exp(-np.arange(len(x)) / SR / t)
def layer(*L): # (sound, gain, start in s) ...
    n = max(len(x) + int(t * SR) for x, g, t in L); o = np.zeros(n)
    for x, g, t in L: i = int(t * SR); o[i:i + len(x)] += norm(x) * g
    return o
def trem(x, hz, dep=.7): t = np.arange(len(x)) / SR; return x * (1 - dep + dep * (.5 + .5 * np.sin(2 * np.pi * hz * t)) ** 2)
def ring(x, hz): return x * np.sin(2 * np.pi * hz * np.arange(len(x)) / SR)
def tight(x, th=.05): # start on the sound itself
    i = np.nonzero(np.abs(x) > np.abs(x).max() * th)[0]; return x[max(0, i[0] - 60):]
def fin(x):
    x = hp(tight(x), 35); x = x * 10 ** (-14 / 20) / rms(x); pk = .708
    for _ in range(3): # limiter: round what sticks out, then lift again
        a = np.abs(x); k = .45; x = np.where(a > k, np.sign(x) * (k + (pk - k) * np.tanh((a - k) / (pk - k))), x); g = 10 ** (-14 / 20) / rms(x); x = x * min(g, 1.4)
    m = np.abs(x).max(); x = x * min(1, pk / m); return env(x, .001, .02)
def loopof(x, f=.6): # seamless: the end fades into the start
    n = int(f * SR); a, b = x[:n], x[-n:]; w = np.linspace(0, 1, n); y = x[:-n].copy(); y[:n] = a * np.sqrt(w) + b * np.sqrt(1 - w); return y
def bed(sec, parts, seed, n): # a loop filled with n small events at random times, wrapping round
    r = np.random.default_rng(seed); o = np.zeros(int(sec * SR))
    for i in range(n):
        x = parts[int(r.integers(len(parts)))]; x = env(bend(x, r.uniform(.85, 1.18))) * r.uniform(.3, 1); i0 = int(r.integers(len(o))); idx = (i0 + np.arange(len(x))) % len(o); o[idx] += x
    return o
def level(x, sec=.5): # evens out slow level changes in a loop
    n = int(sec * SR); p = np.convolve(np.r_[x[-n:], x, x[:n]] ** 2, np.ones(n) / n, 'same')[n:-n]; return x / np.sqrt(p + 1e-9 + p.mean() * .05)
sq = lambda i, r=1: whole(f'squelch_{i % 6}', r)
snap = lambda i, r=1: cut('574752', [.36, 1.24, 3.6, 5.5, 7.05, 7.73][i % 6], .16, r, rel=.06)
thud = lambda i, r=1: cut('622737', [2.47, 8.9, 15.34, 17.85, 21.78][i % 5], .9, r, rel=.5)
mfoot = lambda i, r=1: cut('339439', [.62, 1.93][i % 2], .6, r, rel=.25)
def radio(x, hz=0, k=3): x = sat(bp(x, 420, 3000, 3), k); return x * .6 + ring(x, hz) * .7 if hz else x
hiss = lambda i, d=.4: cut('382313', [5, 12, 28.5, 33, 47, 55, 74, 80][i % 8], d)
click = lambda i, r=1: cut('807384', [34.32, 49.82, 66.59, 85.92, 90.5, 95.1, 101.8, 104.22][i % 8], .09, r, rel=.03)
zap = lambda i, d=.3: fall(cut('398274', .2 + i * .4, d), d / 2.5)
drop = lambda i, r=1, d=.4: cut('537758', [3.46, 6.37, 8.54, 10.3, 11.79, 13.45, 14.92, 16.33][i % 8], d, r, rel=.2)
coin = lambda i, r=1, d=.35: cut('477435', [.19, 2.5, 4.62, 6.14, 8.38, 10.05, 11.65][i % 7], d, r, rel=.2)
EL = lambda n, r=1: whole('el_' + n, r)
G = {
 # ---- the Swarm: small ones
 'sk_voice': lambda: [hp(cut('387068', a, d, 1.12), 700) for a, d in ((.85, .5), (1.72, .5), (3.05, .38), (5.5, .55), (6.42, .42), (8.6, .55), (11.72, .5), (13.45, .3))],
 'sk_bite': lambda: [layer((snap(i, 1.35), 1, 0), (sq(i, 1.5), .45, .015), (cut('288941', [.25, .53, .75, .99, 1.3][i], .1, 1.35), .5, 0)) for i in range(5)],
 'sk_hurt': lambda: [cut('288941', a, d, r, r * .9) for a, d, r in ((.25, .16, 1.05), (.53, .12, .95), (.75, .18, 1.1), (.99, .15, 1), (1.29, .13, .9))],
 'sk_die': lambda: [layer((x, 1, 0), (sq(i, .95), .75, .05)) for i, x in enumerate([cut('288941', .25, .22, .85, .5), cut('288941', .73, .24, .9, .55), cut('260640', 8.27, .2, 1.45, .8), cut('260640', 9.02, .24, 1.5, .85), cut('288941', .98, .18, .75, .45), cut('260640', 10.37, .2, 1.6, .9), cut('260640', 12.36, .2, 1.35, .8)])],
 'hu_tell': lambda: [layer((swell(cut('316916', a, .42, .72, .95, rel=.04), .8), 1, 0), (swell(cut('532226', b, .45, .85, 1.1, rel=.03)), .5, 0)) for a, b in ((6.4, 1), (11.86, 3.2), (12.6, 5.5), (15.44, 8))],
 'hu_leap': lambda: [layer((cut('316916', a, .36, 1.12, .95), 1, 0), (cut('146960', 1.35 + i * .15, .3, 1), .6, 0)) for i, a in enumerate((6.42, 11.88, 12.62, 15.46))],
 'hu_voice': lambda: [hp(cut('532226', a, .6, 1.1, at=.03, rel=.2), 420) for a in (.4, 2.3, 4.2, 6.3, 8.4, 10.6)],
 'hu_die': lambda: [layer((cut('316916', a, .42, r, r * .62), 1, 0), (sq(i + 2, .9), .7, .08)) for i, (a, r) in enumerate(((6.45, 1.1), (11.9, 1.15), (12.65, 1), (15.47, 1.2), (11.95, .9)))],
 'sp_tell': lambda: [swell(cut('171336', a, .42, 1.1, 1.35, rel=.03), 1) for a in (.5, 1.5, 2.6, 3.8)],
 'sp_spit': lambda: [layer((x, 1, 0), (hiss(i, .3), .3, .05), (sq(i, 1.25), .5, 0)) for i, x in enumerate([cut('232540', 4.64, .2, 1.1), cut('232540', 4.9, .17, 1), cut('232540', 5.09, .17, 1.05), cut('171336', 5.5, .3, .95), cut('232540', 5.29, .16, .95)])],
 'sp_voice': lambda: [cut('506716', a, .6, 1.3, at=.03, rel=.2) for a in (.4, 4.9, 10.2, 14.8, 28.9)] + [cut('445983', .05, .8, 1.1, at=.03, rel=.2)],
 'sp_die': lambda: [layer((x, 1, 0), (sq(i, .75), .8, .06)) for i, x in enumerate([cut('672378', .8, .6, 1.25, .85), cut('672378', 4.3, .55, 1.3, .9), cut('672378', 16, .55, 1.2, .8), cut('232540', .65, .4, 1.1, .75), cut('672378', 11.3, .45, 1.3, .85)])],
 # ---- the Swarm: big ones
 'sw_tell': lambda: [swell(cut('506716', a, .75, .78, .95, rel=.04), 1.2) for a in (1, 5.2, 10.6, 19.6)],
 'sw_lob': lambda: [layer((cut('672378', a, .6, .72), 1, 0), (sq(i, .6), .7, 0), (thud(i, 1.6), .5, 0)) for i, a in enumerate((.8, 4.3, 16, 11.32))],
 'sw_voice': lambda: [cut('506716', a, .8, .72, at=.04, rel=.3) for a in (24.4, 33.3, 37, 39, 44.5)],
 'sw_die': lambda: [layer((cut('506716', a, 1, .85, .5), 1, 0), (cut('641046', 0, 1, .7), .9, .35), (hiss(i, .8), .3, .45)) for i, a in enumerate((44.3, 48.9, 28.8))],
 'br_tell': lambda: [layer((sat(hp(bend(load('488348')[int(a * SR):int((a + .95) * SR)], 1.35, 1.6), 100), 8), 1.1, 0), (whole(f'roar_{i % 3}', .92), .9, .02)) for i, a in enumerate((.85, 11.6, 27.4, 67.1))],
 'br_voice': lambda: [hp(sat(hp(cut('488348', a, d, 1.5, at=.02, rel=.15), 90), 7), 110) for a, d in ((6.3, .35), (9.45, .65), (32.9, .6), (34.2, .5), (56.4, .45), (17.7, .6))],
 'br_hurt': lambda: [hp(sat(hp(cut('488348', a, .4, 1.9, 1.5), 110), 8), 140) for a in (6.95, 14.5, 34.25, 56.45, 9.6)],
 'br_die': lambda: [layer((sat(cut('391552', a, 1.15, .82, .55), 2), 1, 0), (sq(i, .6), .5, .3), (thud(i, 1.2), 1, .95)) for i, a in enumerate((.15, 5.4, 17.85, 64.2))],
 'ch_tell': lambda: [layer((cut(k, a, .75, .86, .97), 1, 0), (sat(cut('352698', b, .5, .6), 2), .55, 0)) for k, a, b in (('479814', 5.22, .08), ('479814', 12.93, .88), ('479814', 19.68, 2.4), ('437949', 4.1, 2.7), ('437949', 7.6, 1.5))],
 'ch_voice': lambda: [sat(cut('685761', a, .65, .85, at=.03, rel=.2), 1.5) for a in (6.6, 8.2, 12.2, 13.6, 14.8, 18.3)],
 'ch_hurt': lambda: [cut('479814', a, .3, 1.05, .85) for a in (8.1, 15.5, 16.95, 24.65)],
 'ch_die': lambda: [layer((cut('479814', a, .95, .72, .42), 1, 0), (sat(cut('685761', 12.5 + i, .8, .7), 2), .5, .1), (thud(i, 1.15), 1, 1.15)) for i, a in enumerate((23.02, 28.57, 36.24))],
 'ch_crash': lambda: [layer((cut('703247', .02, 1.1, r), 1, 0), (thud(i, 1.4), .8, 0), (cut('352698', .88, .28, .55), .5, .1)) for i, r in enumerate((1.1, .95, 1.25))],
 'st_heavy': lambda: [layer((mfoot(i, r), 1, 0), (thud(i, 1.9), .7, 0), (cut('353907', [.2, 6.94][i % 2], .2, .9), .35, .02)) for i, r in enumerate((1, 1.1, .92, 1.18, .97, 1.06))],
 'st_titan': lambda: [layer((thud(i, .85), 1, 0), (cut('336023', .3 + i * .8, .6, .7), .22, .06)) for i in range(5)],
 'ti_tell': lambda: [layer((sat(swell(cut('479380', a, 1, .92, 1.08, rel=.05), .8), 2), 1, 0), (whole(f'roar_{i}', .62), .7, 0)) for i, a in enumerate((8.3, 34.3, 51.95))],
 'ti_beam': lambda: [layer((env(sat(load('382313')[int(a * SR):int((a + 1.7) * SR)], 2), .05, .2), 1, 0), (sat(cut('479380', b, 1.35, .8, rel=.3), 3), .8, 0), (lp(cut('506716', 4.6 + i * 5, 1.2, .7), 900), .5, 0)) for i, (a, b) in enumerate(((73.2, 40.9), (76, 41.8), (47, 43)))],
 'ti_voice': lambda: [hp(sat(hp(cut(k, a, 1.4, .85, at=.05, rel=.4), 60), 5), 70) for k, a in (('479380', 15.8), ('479380', 21.7), ('527844', 1.1), ('527844', 4.8), ('527844', 7.4))],
 'ti_die': lambda: [layer((sat(cut('479380', a, 2.4, .85, .45, rel=.6), 2.5), 1, 0), (cut('703247', 0, 2.6, .6), .8, 2.1), (cut('506716', 38.9, 1.2, .5), .5, 1.2)) for a in (56.3, 4.1)],
 # ---- Descant, Undertone, Cantor
 'fl_voice': lambda: [cut('403373', a, .2, r) for a, r in ((2.71, .9), (6.49, 1), (7.3, .82), (8.61, 1.1), (16.56, .95), (21.06, .85), (30.67, 1.05))],
 'fl_tell': lambda: [layer((x, 1, 0), (cut('403373', [2.71, 7.3, 8.61, 30.67][i], .18, .7), .8, 0), (cut('403373', [16.56, 21.06, 24, 44.3][i], .18, .85), .6, .2)) for i, x in enumerate([cut('565024', 2.5, .6, 1.15, 1.35), cut('565024', 3.2, .6, 1.05, 1.3), cut('391552', 30.8, 1, 1.7, 2.1), cut('565024', 2.8, .65, 1.3, 1.1)])],
 'fl_dive': lambda: [layer((swell(hp(cut('596541', a, .4, .9), 200), .6), 1, 0), (cut('565024', 3.6, .4, 1.5, 1.05), .4, 0)) for a in (.18, .94, 1.53, 2.48)],
 'fl_die': lambda: [layer((cut('403373', a, .19, .95, .6), 1, 0), (cut('403373', b, .19, .75, .45), .8, .16), (cut('506940', 1.4 + i * .65, .2, 1.4), .6, .3), (sq(i, 1.1), .8, .42)) for i, (a, b) in enumerate(((8.61, 49.5), (7.3, 52.31), (24.03, 62.95), (30.67, 90.78)))],
 'bu_voice': lambda: [sat(cut('352698', a, d, .55), 1.6) for a, d in ((.08, .55), (.88, .28), (1.6, .24), (2.35, .5), (4.83, .28))],
 'bu_swell': lambda: [swell(layer((lp(cut('260130', a, .72, .75, rel=.03), 2500), 1, 0), (lp(cut('336023', .2 + i, .7, .6, rel=.03), 700), 1.1, 0)), 1) for i, a in enumerate((8.6, 11, 13.4))],
 'bu_burst': lambda: [layer((cut(k, .01, .9, r), 1, 0), (sat(cut('352698', b, .4, .62, .5), 2), .8, .05), (cut('353907', .2, .3, .9), .6, 0)) for k, r, b in (('703247', 1.3, .08), ('703248', 1.2, 2.35), ('703247', 1.1, 1.58), ('703248', 1, .88))],
 'bu_die': lambda: [layer((cut('260640', a, .7, .62, .4), 1, 0), (sq(i, .7), .6, .1), (cut('353907', .2, .3, .8), .5, .5)) for i, a in enumerate((11.2, 20.6, 23.3, 1))],
 'ca_rush': lambda: [layer((sat(cut('488348', a, 1.1, 1, 1.25), 3.5), 1, 0), (cut('437949', b, .8, .62, .75), .7, 0), (whole('roar_0', .7), .7, 0)) for a, b in ((45.05, 3.8), (67.2, 7.6), (17.8, 9.7))],
 'ca_song': lambda: [swell(env(sum(norm(cut('437973', a + j * .05, 1.15 * q * .66, q * .66, q * .7, at=.2, rel=.03))[:int(1.1 * SR)] * g for j, (q, g) in enumerate(((.5, 1), (.75, .8), (1, 1), (1.2, .7), (1.5, .5)))), .1, .03), .7) for a in (25.8, 7.4, 13.1)],
 'ca_pulse': lambda: [layer((thud(i, .8), 1, 0), (fall(sum(norm(cut('437973', 26.2, .5 * q, q * .6))[:int(.7 * SR)] for q in (.75, 1, 1.5)), .25), .8, 0)) for i in range(2)],
 'ca_open': lambda: [sat(cut('685761', a, 1.1, .62, .5, at=.03, rel=.4), 1.8) for a in (6.7, 12.3, 14.4)],
 'ca_die': lambda: [layer((sat(cut('479380', 40.8, 2.2, .8, .4, rel=.5), 2), 1, 0), (cut('437973', 18.4, 2, .6, .35), .9, .2), (thud(0, .8), 1.1, 2.3), (cut('641046', 0, 1, .6), .7, 1.4))],
 # ---- shared by the Swarm
 'gore': lambda: [cut('641046', 0, .8, .95), cut('528263', 0, .4, .9), cut('641046', .05, .7, 1.25)] + [layer((sq(i, .62), 1, 0), (cut('528263', 0, .35, .7 + i * .12), .8, .03)) for i in range(3)],
 'burnt': lambda: [fall(hp(cut(k, a, 1.1, r), 300), .5) for k, a, r in (('468911', 2, 1), ('468911', 9.5, .9), ('239639', 4, 1.05), ('239639', 9, .95))],
 'body': lambda: [layer((whole(f'impactSoft_heavy_00{i % 2}', .8 + i * .07), 1, 0), (sq(i, .7), .5, .02)) for i in range(4)],
 'splash': lambda: [layer((sq(i, .8), 1, 0), (fall(hiss(i, .8), .3), .8, .03), (cut('232540', 4.64, .15, .7), .6, 0)) for i in range(5)],
 'hatch': lambda: [layer((snap(i, .8), .8, 0), (sq(i + 1, .8), 1, .05), (cut('387068', [3.05, 8.6, 13.45, 6.42][i], .35, 1.5), .5, .18)) for i in range(4)],
 'breach': lambda: [layer((EL('rumble', .85), 1, 0), (cut('703247', 0, 2.4, r), .8, .2), (lp(cut('336023', .1, 3, .6), 900), .6, .1)) for r in (.6, .75)] ,
 'bugcall': lambda: [trem(layer((cut('479814', a, 1, 1.25, 1.5), 1, 0), (cut('316916', 6.4, .5, .9, 1.1), .6, 0), (cut('316916', 11.86, .5, 1, 1.2), .6, .45)), 9, .6) for a in (12.93, 19.68, 34.7)],
 # ---- the Tithe: voices
 'ma_radio': lambda: [layer((radio(cut(k, a, d, 1), hz), 1, .05), (cut('524205', 0, .17), .5, 0), (click(i), .35, .07 + d)) for i, (k, a, d, hz) in enumerate((('634877', .38, .32, 0), ('634877', 1.05, .38, 90), ('634877', 1.9, .4, 0), ('634877', 3.15, .38, 120), ('634877', 4.55, .5, 0), ('634877', 5.4, .35, 75), ('424153', 25.05, .35, 110), ('424153', 27.05, .4, 60)))],
 'ma_alert': lambda: [layer((radio(cut(k, a, d, 1.12), hz, 5), 1, .06), (click(i, .8), .8, 0), (cut('524205', 0, .17, 1.4), .7, .03)) for i, (k, a, d, hz) in enumerate((('634877', 2.05, .3, 160), ('634877', 4.55, .25, 140), ('634877', 1.15, .28, 180), ('424153', 15.18, .28, 150)))],
 'ma_call': lambda: [trem(layer((radio(cut('424153', a, 1.1, .9), 130, 5), 1, 0), (cut('524205', 0, .17, .8), .9, 0), (cut('524205', 0, .17, .8), .9, .4), (cut('524205', 0, .17, .8), .9, .8), (EL('machinecall'), 1.1, .1)), 6, .4) for a in (28.1, 47.98, 60.6)],
 # ---- the Tithe: small units
 'ba_step': lambda: [layer((cut('729437', [.1, .69][i % 2], .28, r), 1, 0), (drop(i, .7, .12), .3, 0)) for i, r in enumerate((1, 1.08, .92, 1.15, .96, 1.04))],
 'ba_tell': lambda: [layer((click(i), 1, 0), (swell(cut('322021', a, .3, .6, .95, rel=.02), .8), .8, .04), (click(i + 3, 1.3), .8, .34)) for i, a in enumerate((.2, 1.8, 3.33, 6.05))],
 'bolt': lambda: [env(layer((EL('bolt', r), 1, 0), (lp(whole(g, .8), 3500), .55, 0), (click(i, .7), .3, 0))[:int(.5 * SR)], .001, .25) for i, (g, r) in enumerate((('gunMpistol_0', 1), ('gunMpistol_1', .94), ('gunPistol_0', 1.06), ('gunPistol_1', .97), ('gunSmg_1', 1.03)))],
 'hbolt': lambda: [env(layer((EL('hbolt', r), 1, 0), (lp(whole(g, .6), 2200), .8, 0), (drop(i, .6, .25), .3, 0))[:int(.8 * SR)], .001, .4) for i, (g, r) in enumerate((('gunRevolver_0', 1), ('gunRevolver_1', .93), ('gunDmr_0', 1.05), ('gunDmr_1', .97), ('gunRevolver_0', .88)))],
 'sh_step': lambda: [hp(layer((coin(i, 1.5, .16), 1, 0), (click(i, 1.4), .8, .05)), 900) for i in range(6)],
 'sh_tell': lambda: [swell(cut('799512', a, .4, .85, 1.7, rel=.02), .7) for a in (7.5, 8.58, 9.7, 12)],
 'sh_rush': lambda: [layer((cut('799512', 14.6 + i * 1.3, .5, 1.6, 1), .9, 0), (hp(EL('slash', .9 + i * .06), 500), 1, 0), (coin(i, 1.2, .25), .5, .03)) for i in range(4)],
 'li_tell': lambda: [layer((cut('532695', a, .26, .85, 1.25), 1, 0), (click(i, 1.5), .6, .18)) for i, a in enumerate((.1, .62, 1.15, 1.65))],
 'li_die': lambda: [layer((cut('387985', 5 + i * 4, 1.4, 2.6, .8, rel=.2), .8, 0), (zap(i, .25), .6, 0), (drop(i, .9, .35), 1, .75)) for i in range(4)],
 'ma_die': lambda: [layer((drop(i, .75, .45), 1, 0), (coin(i, .9, .35), .7, .06), (zap(i, .4), .5, .02), (cut('395378', .1 + i * .2, .7, 1.3, .6), .8, .1)) for i in range(7)],
 'ma_hit': lambda: [layer((drop(i, r, .18), 1, 0), (cut('94127', .03, .2, 1.1 + i * .08), .6, 0)) for i, r in enumerate((1.1, .95, 1.25, 1, 1.15, .9, 1.05))],
 # ---- the Tithe: heavies
 'as_step': lambda: [layer((EL('mstep', r), 1, 0), (cut('468094', .01, .35, .8 * r), .6, 0), (cut('94127', .03, .4, .5 * r), .5, .02)) for r in (1, .93, 1.08, .88, 1.03)],
 'as_spin': lambda: [layer((swell(cut('401968', a, 1.2, 1, 2.2, rel=.02), .7), 1, 0), (cut('476943', .03, .5, 1.1), .7, 0), (swell(EL('spinup', 1.05)), .7, 0)) for a in (6, 12.5, 18)],
 'as_voice': lambda: [layer((cut('172411', a, .75, .62), 1, 0), (cut('212941', b, .5, .7), .6, .1)) for a, b in ((1.3, .5), (4, 1.4), (8.5, 3.1), (12, 4.8), (28.85, 7.8))],
 'as_hurt': lambda: [layer((cut('556714', .33 + i * .35, .5, 1.3), 1, 0), (cut('94127', .03, .3, .7), .8, 0)) for i in range(4)],
 'as_die': lambda: [layer((cut('703247', 0, 1.8, r), 1, 0), (cut('556714', .33, 1.8, .8), .9, .25), (cut('476943', 2.65, 3, 1, .35, rel=.6), .8, .4), (zap(i, .6), .6, .1), (drop(i, .5, .6), .7, 1.5)) for i, r in enumerate((.9, 1.05, .8))],
 'le_tell': lambda: [layer((cut('212941', a, .85, 1, 1.25, rel=.05), 1, 0), (click(i, .7), 1, 0), (click(i + 2, .7), .9, .8)) for i, a in enumerate((.35, 1.4, 4.65, 7.75))],
 'le_fire': lambda: [layer((EL('rlaunch', r), 1, 0), (fall(cut('457294', a, .8, .9), .3), .8, .03), (lp(whole('gunShotgun_0', .7), 1500), .7, 0)) for r, a in ((1, .05), (.92, 6.35), (1.08, 8))],
 'ma_steam': lambda: [fall(cut('457294', a, .7, r), .3) for a, r in ((.02, 1.1), (6.32, 1.2), (9, 1.05), (11, 1.3))],
 'fab_press': lambda: [layer((cut('468094', 0, .4, r), 1, 0), (cut('212941', a, .5, .8), .7, .1), (fall(cut('457294', .02 + i, .6, 1), .25), .5, .3), (cut('94127', .03, .4, .6 * r), .7, .02)) for i, (r, a) in enumerate(((1, .5), (.9, 3.1), (1.1, 4.7), (.95, 7.8)))],
 'ma_drop': lambda: [layer((EL('dropship', r), 1, 0), (lp(cut('387985', 10 + i * 9, 2.2, .45, .6), 700), .9, 0), (fall(cut('457294', 6.4, 1.2, .7), .5), .4, .8)) for i, r in enumerate((1, .92))],
}
S = lambda *a: [cut(k, t, d) for k, t, d in a]
LOOPS = { # seamless beds
 'lp_legs0': lambda: hp(level(loopof(load('250540')[int(1 * SR):int(9.6 * SR)])), 500) + .8 * level(bed(8, S(*[('202108', t, .12) for t in (1.56, 2.53, 3.63, 4.63, 5.4, 9.3, 10.4)]), 3, 70)) + .5 * level(bed(8, S(*[('521869', t, .3) for t in (.2, .7, 1.2, 1.8)]), 4, 26)),
 'lp_legs1': lambda: hp(level(loopof(load('250540')[int(11 * SR):int(19.6 * SR)])), 500) + .8 * level(bed(8, S(*[('202108', t, .12) for t in (1.56, 2.53, 3.63, 4.63, 5.4, 9.3, 10.4)]), 13, 70)) + .5 * level(bed(8, S(*[('521869', t, .3) for t in (.2, .7, 1.2, 1.8)]), 14, 26)),
 'lp_mass0': lambda: bed(9, S(('387068', .85, .6), ('387068', 5.5, .6), ('532226', 2, .7), ('532226', 6, .7), ('506716', .5, .8), ('506716', 28.9, .8), ('352698', 2.35, .5)) + [bend(x, .75) for x in S(('387068', 8.6, .9), ('403373', 2.71, .2), ('316916', 10.2, .2))], 5, 60),
 'lp_mass1': lambda: bed(9, S(('387068', 1.7, .6), ('387068', 11.7, .7), ('532226', 4, .7), ('532226', 9, .7), ('506716', 10, .8), ('506716', 33.4, .6), ('352698', 3.5, .2)) + [bend(x, .75) for x in S(('387068', 6.4, .5), ('403373', 8.61, .2), ('445983', .05, .8))], 6, 60),
 'lp_wings': lambda: level(bed(4, [env(hp(x, 120), .02, .08) for x in S(('546823', 2.55, .5), ('546823', 3, .5), ('546823', 6.6, .5), ('546823', 7.2, .5), ('546823', 7.7, .5), ('546823', 14.1, .5), ('546823', 14.9, .5))], 7, 28), .4),
 'lp_tunnel': lambda: level(loopof(lp(bend(load('336023')[int(.1 * SR):int(4.3 * SR)], .62), 900))[:int(5.5 * SR)], 1) + .6 * level(bed(5.5, [lp(bend(x, .7), 2600) for x in S(('260130', .9, .3), ('260130', 8.4, .4), ('260130', 9.95, .4), ('260130', 11.1, .5), ('260130', 15.1, .3))], 8, 26), .6),
 'lp_treads': lambda: level(loopof(lp(load('438114')[int(40 * SR):int(47 * SR)], 3500))) + .45 * bed(6.4, S(('94127', .03, .3), ('537758', 3.46, .2), ('537758', 8.54, .2)), 9, 22),
 'lp_rotor': lambda: loopof(hp(bend(load('387985')[int(6 * SR):int(16 * SR)], 1.9), 250)),
 'lp_ship': lambda: loopof(lp(bend(load('387985')[int(20 * SR):int(24 * SR)], .5), 1600)) + 0,
 'lp_fab': lambda: level(loopof(lp(bend(load('438114')[int(60 * SR):int(66 * SR)], .7), 1200)))[:int(7.9 * SR)] + .8 * bed(7.9, S(('212941', .5, .7), ('212941', 4.7, .6), ('457294', .02, .5), ('468094', 0, .35)), 10, 7),
}
def write(n, x):
    p = os.path.join(OUT, f'fo_{n}.ogg')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libvorbis', '-q:a', '3.5', p], input=x.astype(np.float32).tobytes(), check=True)
    S = np.abs(np.fft.rfft(x)) ** 2; c = (S * np.fft.rfftfreq(len(x), 1 / SR)).sum() / S.sum(); on = np.nonzero(np.abs(x) > np.abs(x).max() * .1)[0][0] / SR
    print(f'{n:12s} {len(x) / SR:5.2f}s L{20 * np.log10(rms(x)):6.1f} pk{20 * np.log10(np.abs(x).max()):5.1f} centre{c:6.0f}Hz onset{on * 1000:4.0f}ms', flush=True)
for n, f in G.items():
    CUR = n
    if ONLY and n not in ONLY: continue
    for i, x in enumerate(f()): write(f'{n}_{i}', fin(x))
for n, f in LOOPS.items():
    CUR = n
    if ONLY and n not in ONLY: continue
    x = f(); x = hp(np.r_[x, x], 35)[len(x):]; x = x / np.sqrt((x * x).mean()) * .1; x = np.where(np.abs(x) > .5, np.sign(x) * (.5 + .2 * np.tanh((np.abs(x) - .5) / .2)), x); write(n, x)
if not ONLY: open('/tmp/foes/used.txt', 'w').write('\n'.join(sorted(k for k in USED if k.isdigit())))
