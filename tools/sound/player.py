#!/usr/bin/env python3
# Builds the soldier's sounds, one file of evenly spaced takes per group (sounds/pl_<group>.ogg, slot length in the table it prints for 01f-player.js): python3 -I tools/sound/player.py <dir with the recordings, any depth> sounds [group,...]
# Recordings: the freesound.org pages in assets/credits/sounds-player.md (tools/sound/fsget.sh). Takes are picked by measurement: pick() finds onsets
# and keeps the ones with the quietest run-up and a level near the others', so a new source needs no hand-written times. Prints a table; docs/audio/player.md.
import subprocess, sys, os, glob, numpy as np
from scipy.signal import butter, sosfilt, iirpeak, lfilter
SR = 44100; RAW, OUT = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
FILES = {os.path.splitext(os.path.basename(f))[0]: f for f in glob.glob(os.path.join(RAW, '**', '*.*'), recursive=True)}; CACHE = {}
def load(k):
    if k not in CACHE:
        f = FILES.get(k) or os.path.join(OUT, k + '.ogg')
        CACHE[k] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(np.float64)
    return CACHE[k]
S = lambda t: int(t * SR)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return lp(hp(x, a, o), b, o)
def tilt(x, db, f=1500): return x + (10 ** (db / 20) - 1) * hp(x, f, 1) # treble up or down
def bend(x, r0, r1=None):
    r1 = r0 if r1 is None else r1; m = max(r0, r1)
    if m > 1.05: x = lp(x, SR * .46 / m, 4)
    p = np.cumsum(np.linspace(r0, r1, int(len(x) / ((r0 + r1) / 2)))); return np.interp(p, np.arange(len(x)), x, right=0)
def env(x, a=.002, r=.06):
    x = x.copy(); n = min(len(x), max(1, S(a))); x[:n] *= np.linspace(0, 1, n); m = min(len(x), max(1, S(r))); x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def fall(x, t): return x * np.exp(-np.arange(len(x)) / SR / t)
def rms(x, w=.1): n = S(w); x = np.pad(x, (0, max(1, n - len(x) + 1))); c = np.cumsum(np.r_[0, x * x]); return np.sqrt(((c[n:] - c[:-n]) / n).max() + 1e-12)
def norm(x): return x * .2 / rms(x)
def cut(k, a, d, r=1, r1=None, at=.002, rel=.06): return env(norm(bend(load(k)[max(0, S(a)):S(a + d)], r, r1)), at, rel)
def layer(*L): # (sound, gain, start in s) ...
    o = np.zeros(max(len(x) + S(t) for x, g, t in L))
    for x, g, t in L: o[S(t):S(t) + len(x)] += norm(x) * g
    return o
def onsets(k, gap=.15, th=.13, sm=.005):
    x = load(k); n = S(sm); m = len(x) // n; e = np.sqrt((x[:m * n].reshape(m, n) ** 2).mean(1) + 1e-12); t = max(np.percentile(e, 99.5) * th, np.percentile(e, 20) * 3); out = []; last = -9
    for i in range(m):
        if e[i] > t and (i == 0 or e[i] > 1.7 * e[max(0, i - 5):i].min()) and i * sm - last > gap: out.append((i * sm, e[i:i + 16].max(), np.sqrt((e[max(0, i - int(.15 / sm)):max(1, i - 1)] ** 2).mean()) if i else 1e-6)); last = i * sm
    return out
def pick(k, n, d, r=1, gap=.35, t0=0, t1=1e9, rel=.08, loud=0, th=.13):
    O = [o for o in onsets(k, gap, th) if t0 <= o[0] < t1]; x0 = load(k); end = len(x0) / SR; O = [o for o in O if o[0] + d * .7 < end]
    med = np.median(sorted(o[1] for o in O)[len(O) // 3:]); score = lambda o: 20 * np.log10(o[1] / (o[2] + 1e-5)) - 1.2 * abs(20 * np.log10(o[1] / med) - loud)
    cen = {}
    for o in O: y = x0[S(o[0]):S(o[0] + min(d, .2))]; s = np.abs(np.fft.rfft(y)) ** 2; cen[o[0]] = (s * np.fft.rfftfreq(len(y), 1 / SR)).sum() / s.sum()
    mc = np.median(list(cen.values())); B = sorted(sorted(O, key=lambda o: score(o) - 14 * abs(np.log2(cen[o[0]] / mc)))[-n:]) # and none that sounds like something else
    if len(B) < n: print('   only', len(B), 'of', n, 'in', k)
    res = []
    for o in B:
        nx = min([q[0] for q in O if q[0] > o[0] + .1] + [end]); L = min(d, max(.1, nx - o[0] - .02)); res.append(cut(k, o[0] - .006, L, r, rel=min(rel, L * .5)))
    return res
def tight(x, th=.05): i = np.nonzero(np.abs(x) > np.abs(x).max() * th)[0]; return x[max(0, i[0] - 40):]
def fin(x, lo=35, over=1.6):
    x = hp(tight(x), lo); i = np.nonzero(np.abs(x) > np.abs(x).max() * .006)[0]; x = x[:i[-1] + 1]; pk = .708; x = x * min(10 ** (-14 / 20) / rms(x), over * pk / np.abs(x).max()) # clicks stay clicks: at most 4 dB of rounding
    for _ in range(3): a = np.abs(x); k = .45; x = np.where(a > k, np.sign(x) * (k + (pk - k) * np.tanh((a - k) / (pk - k))), x); x = x * min(10 ** (-14 / 20) / rms(x), 1.15)
    return env(x * min(1, pk / np.abs(x).max()), .0005, .02)
def reson(x, fs, q): # the recording rings through tuned resonators, like a struck piece of metal; q below 1 = decay time in s
    x = np.r_[x, np.zeros(S(.5))]; o = np.zeros(len(x))
    for f, g in fs: y = lfilter(*iirpeak(f, q if q >= 1 else np.pi * f * q, fs=SR), x); o += y * g * (1 if q >= 1 else .2 / rms(y))
    return o
def helmet(x): # a voice inside a helmet: no lows, no air, the shell's two resonances, a very short echo
    x = bp(x, 230, 3300, 2); d = S(.0021); e = np.r_[np.zeros(d), x[:-d]]; return x * .8 + e * .35 + reson(x, [(820, .9), (2050, .5)], 4)[:len(x)] * .6
def each(L, f): return [f(x, i) for i, x in enumerate(L)]
def cyc(L, i): return L[i % len(L)]
def rattle(i, r=1, d=.3): return cut('854142', cyc([1.28, 3.11, 5.5, 7.34, 8.57, 9.29, 12.17, 15.16, 16.62, 18.9], i), d, r, rel=.12)
def cloth(i, r=1, d=.35): return cut('870604', cyc([6.7, 8.82, 9.58, 13.08, 17.5, 27.02, 32.09, 35.23, 42.44, 48.61, 51, 55.08], i), d, r, at=.03, rel=.15)
relay = lambda n, d=.1, r=1: pick('807384', n, d, r, gap=.3, t0=20, rel=.04)
key = lambda n, r=1: pick('697389', n, .09, r, gap=.12, t1=60, rel=.05)
def gun(k, n, d, takes): # Yair's shots, more takes: the snap of one with the body of another, treble a little up or down
    R = []; c = S(.012); w = np.linspace(0, 1, S(.004))
    for i in range(n):
        a, b = load(f'{k}_{i % takes}'), load(f'{k}_{(i + (i // takes)) % takes}'); m = min(len(a), len(b)); y = b[:m].copy(); y[:c] = a[:c]; y[c:c + len(w)] = a[c:c + len(w)] * (1 - w) + b[c:c + len(w)] * w
        y = tilt(y, [0, 1.6, -1.6, .8, -.8, 2.2, -2.2, 1.2][i % 8])[:S(d)]; y = y / np.abs(y).max() * .89; R.append(env(y, .0005, min(.25, d * .6)))
    return R
def sup(k, takes, body): # through the suppressor: the action and gas of a recorded suppressed gun over a dull body of the picked shot
    A = pick('166493', 4, .16, gap=.2, t1=3) + [cut('380185', 0, .2), cut('396015', 0, .2)]
    return [env(layer((fall(A[(i * 5) % 6], .07), 1, 0), (fall(lp(load(f'{k}_{i % takes}')[:S(.3)], body, 3), .05), .8, 0), (cut('539141', .02, .16, 1.1), .35, 0)), .0005, .1) for i in range(6)]
ID = lambda x: x
G = {
 # ---- guns
 'g_rifle': lambda: gun('gunRifle', 8, .34, 4), 'g_smg': lambda: gun('gunSmg', 6, .28, 3), 'g_mpistol': lambda: gun('gunMpistol', 6, .22, 2),
 'g_shotgun': lambda: gun('gunShotgun', 4, 1.1, 2), 'g_dmr': lambda: gun('gunDmr', 4, 1.1, 2), 'g_pistol': lambda: gun('gunPistol', 5, .75, 2), 'g_revolver': lambda: gun('gunRevolver', 4, 1.05, 2),
 'tail_r': lambda: [env(load(f'gunRifle_{i}')[S(.05):], .03, .5) for i in range(4)], 'tail_s': lambda: [env(load(f'gunSmg_{i}')[S(.05):], .03, .4) for i in range(3)],
 'tail_far': lambda: [env(layer((lp(load('337240')[S(.03):], 2600 - 350 * i), 1, 0), (lp(bend(load('gunDmr_%d' % (i % 2)), .7), 900), .5, .12 + .05 * i)), .02, .8) for i in range(3)],
 'tail_big': lambda: [env(layer((lp(bend(load('337240'), r), 1500), 1, 0), (bend(load('668071')[S(.1):], r * .8), .4, .1), (lp(load('384717')[S(.5):S(2)], 400), .5, .05)), .02, .9) for r in (.8, .7, .62)],
 'punch': lambda: [env(layer((lp(load('384717')[S(.03):S(.45)], 170), 1, 0), (lp(load('668071')[:S(.3)], 260), .6, 0)), .002, .25)] + [env(lp(bend(load('668071')[:S(.35)], r), 240), .002, .2) for r in (.85, 1.05)],
 'mech': lambda: each([cut('263513', a, .09, 1.3, rel=.05) for a in (.24, 1.07, 2.27, 4.28)] + [cut('393732', a, .08, 1.15, rel=.05) for a in (1.39, 5, 6.96, 16.67)], lambda x, i: hp(x, 900)),
 'mechh': lambda: [layer((cut('393732', a, .14, .7), 1, 0), (rattle(i, .8, .12), .3, .02)) for i, a in enumerate((1.04, 9.21, 14.03, 16.26, 15.12))],
 'lock': lambda: [layer((cut('263513', a, .16, .92), 1, 0), (cut('263513', b, .08, 1.2), .5, .05)) for a, b in ((2.88, 1.07), (3.66, 4.28), (1.57, 1.07))],
 'sup_rifle': lambda: sup('gunRifle', 4, 700), 'sup_smg': lambda: sup('gunSmg', 3, 950), 'sup_shotgun': lambda: sup('gunShotgun', 2, 480), 'sup_dmr': lambda: sup('gunDmr', 2, 560),
 'brass': lambda: pick('210102', 5, .5, 1, gap=.9, rel=.25, th=.2) + pick('490309', 5, .45, 1, gap=.9, rel=.25),
 'brass_soft': lambda: [layer((lp(x, 5200), 1, 0), (cut('530589', [.01, 1.02, 3.33, 4.25, 7.38, 10.41][i % 6], .1), .5, .01)) for i, x in enumerate([fall(y, .05) for y in pick('490309', 5, .14, .95, gap=.9)])],
 'hull': lambda: [cut('620929', .06, .55, r, rel=.2) for r in (1, 1.12)] + [cut('620929', .34, .4, r, rel=.2) for r in (.95, 1.08)] + [cut('436070', 1.6, .35, 1.1, rel=.2)],
 'magout': lambda: [layer((cut('393732', a, .12), 1, 0), (cloth(i, 1, .25), .5, .06)) for i, a in enumerate((1.04, 5.53, 11.1, 14.03))], 'magin': lambda: [cut('171209', 1.2, .22, r) for r in (1, .93, 1.07)],
 'bolt': lambda: [layer((cut('508747', 20.18, .55, r), 1, 0), (cut('263513', 3.46, .3, r), .5, .18)) for r in (1, .94, 1.05)], 'belt': lambda: [layer((rattle(i, .75, .4), 1, 0), (rattle(i + 3, .8, .4), .8, .16), (rattle(i + 5, .7, .4), .8, .33)) for i in range(3)],
 'pouch': lambda: [layer((cloth(i, 1.1, .35), 1, 0), (cut('182235', a, .1), .4, .15)) for i, a in enumerate((1.3, 8.06, 13.6, 19.62))],
 'dry': lambda: [cut('171211', 1.29, .16, r) for r in (1, 1.06, .94)] + [cut('182235', a, .1) for a in (1.31, 8.07, 19.64)],
 'draw': lambda: [layer((cloth(i, 1.15, .3), .7, 0), (cut('272394', a, .14), .8, .05), (cut('272394', b, .1), .6, .16)) for i, (a, b) in enumerate(((3.04, 5.25), (16.82, 18.5), (18.36, 5), (20.57, 24.86), (5.24, 16.7)))],
 'drawh': lambda: [layer((cloth(i + 4, .85, .4), .8, 0), (cut('272394', a, .2, .72), 1, .06), (rattle(i, .7, .25), .4, .1), (cut('393732', b, .12, .7), .7, .2)) for i, (a, b) in enumerate(((16.82, 9.2), (18.36, 6.95), (20.57, 16.66)))],
 'pin': lambda: [layer((hp(cut('854142', a, .22, 1.2), 2500), .7, 0), (cut('475195', b, .07), .6, .05)) for a, b in ((4.08, 3.04), (8.57, 12.06), (15.16, 15.05), (12.17, 23.09))],
 # ---- impacts and near misses
 'rock': lambda: [layer((x, 1, 0), (cut('521955', [.03, .8, 1.04, 1.73, 2.16, 2.36, .61, 1.41][i % 8], .3, 1.1), .4, .015)) for i, x in enumerate(pick('179360', 7, .14, 1.15, gap=.2, th=.25) + [cut('431019', .03, .14, 1.1)])],
 'dirt': lambda: [layer((lp(fall(cut('789388', .15, .3, r), .07), 2600), 1, 0), (x, .55, .01)) for x, r in zip(pick('179341', 6, .4, 1, gap=.6, rel=.25), (1, 1.15, .9, 1.07, .96, 1.22))],
 'snowhit': lambda: [layer((fall(x, .06), 1, 0), (lp(fall(cut('789388', .15, .25, 1.1), .04), 1400), .7, 0)) for x in pick('451962', 6, .25, 1.35, gap=.4)],
 'icehit': lambda: each(pick('403615', 6, .2, 1.1, gap=.2, th=.2), lambda x, i: hp(x, 500)),
 'metal': lambda: pick('182240', 7, .35, 1.12, gap=.5, rel=.2) + [cut('267893', .25, .3, 1.15, rel=.2)],
 'chitin': lambda: [hp(fall(x, .035), 700) for x in pick('403615', 5, .1, .8, gap=.12, th=.25)],
 'ric': lambda: [hp(cut(k, a, d, r, rel=.2), 700) for k, a, d, r in (('30932', .98, .55, 1), ('30932', 1.61, .6, 1), ('148840', .42, .4, 1), ('148840', .84, .45, 1.1), ('148840', 1.35, .4, 1), ('30932', 1.61, .5, 1.25), ('148840', .42, .38, .85))],
 'whiz': lambda: [hp(x, 350) for x in pick('138680', 9, .26, 1, gap=.14, rel=.14, th=.3)] + [cut('789222', .06, .3, 1.2, rel=.15)],
 'crackby': lambda: [layer((cut('855248', 0, .06, r), 1, 0), (cut('138680', a, .2, 1.3), .5, .004)) for r, a in ((1, .71), (1.15, 1.58), (.9, 2.04), (1.07, 3.57))],
 # ---- the soldier
 'st_gravel': lambda: pick('556002', 5, .38, 1, gap=.5, t0=19, rel=.18) + [cut('521588', a, .34, rel=.15) for a in (.09, .85, 1.56)],
 'st_soil': lambda: [lp(x, 3600) for x in pick('530589', 5, .3, .95, gap=.7, rel=.15)] + [lp(cut('854190', a, .3, 1, rel=.15), 3200) for a in (.13, .69, 1.84)],
 'st_snow': lambda: pick('451962', 10, .4, 1, gap=.42, rel=.18), 'st_ice': lambda: [layer((x, .8, 0), (cut('521590', [.09, .69, 1.25, 1.8, 2.4, 3.01][i], .14), 1, 0)) for i, x in enumerate(pick('403615', 6, .3, 1, gap=.25, rel=.15))],
 'st_mud': lambda: pick('770097', 8, .38, .95, gap=.33, rel=.18), 'st_water': lambda: pick('249911', 5, .45, 1, gap=.5, rel=.22) + [hp(x, 120) for x in pick('531571', 5, .45, 1, gap=.6, t0=6, t1=14, rel=.22)],
 'st_metal': lambda: pick('398937', 9, .3, 1, gap=.5, rel=.14), 'scuff': lambda: [bp(cut('556002', a, .22, 1.1, at=.03, rel=.12), 500, 7000) for a in (25.98, 29.3, 31.4, 33.9, 35.2, 36.6)],
 'cloth': lambda: [cloth(i, 1, .3) for i in range(10)], 'rig': lambda: [layer((rattle(i, .62, .3), .8, 0), (cloth(i + 2, .8, .3), .6, 0)) for i in range(8)], 'rigl': lambda: [layer((rattle(i, .9, .16), .4, .01), (cloth(i + 5, 1.1, .25), 1, 0)) for i in range(6)],
 'fall': lambda: [layer((cut('504626', a, .6, r, rel=.3), 1, 0), (rattle(i, .6, .3), .35, .02), (cloth(i, .8, .4), .5, 0)) for i, (a, r) in enumerate(((.37, 1), (.37, 1.13), (.37, .9), (.54, 1.05)))],
 'slide': lambda: [env(layer((bp(cut('179341', a, .55, .8, at=.05, rel=.3), 200, 5000), 1, 0), (cloth(i + 1, .8, .45), .6, 0)), .05, .3) for i, a in enumerate((7.35, 9.72, 5.4, 11.6))],
 'lunge': lambda: [env(layer((cut('617019', a, .4, 1.1, at=.05, rel=.2), 1, 0), (cloth(i + 6, 1.05, .35), .8, .02)), .04, .2) for i, a in enumerate((102.86, .68, 12.8, 24.56))],
 'burst': lambda: [layer((cut('753109', .11, .5, r, r * .8, rel=.3), 1, 0), (cut('753109', .51, .35, r * .7), .7, .03)) for r in (.62, .7, .56)],
 'breath_in': lambda: [helmet(cut('151206', a, d, r, at=.06, rel=.12)) for a, d, r in ((.18, .5, .9), (1.56, .48, .88), (2.2, .4, .9), (4.95, .48, .92), (6.4, .32, .85))],
 'breath_out': lambda: [helmet(cut('151206', a, d, r, r * .94, at=.06, rel=.2)) for a, d, r in ((.8, .7, .86), (2.95, .35, .84), (3.64, .4, .86), (4.29, .55, .88), (5.6, .42, .84))],
 'breath_hurt': lambda: [helmet(cut('718626', a, d, .95, at=.08, rel=.2)) for a, d in ((.3, .8), (1.2, .75), (2.1, .85), (4.85, .85), (7.6, .85))],
 'pain': lambda: [helmet(cut('588557', a, d, 1.1, 1.02, rel=.08)) for a, d in ((.89, .22), (2.28, .38), (4.54, .22), (6.62, .34), (7.89, .26), (9.12, .28), (10.18, .32), (18.15, .26), (19.24, .25), (20.44, .32))],
 'pain_big': lambda: [helmet(cut('588557', a, d, 1.06, .96, rel=.12)) for a, d in ((11.33, .36), (21.74, .34), (23.11, .32), (27.43, .4), (24.36, .42))],
 'death': lambda: [helmet(layer((cut('256603', a, .62, 1.12, .98, rel=.2), 1, 0), (cut('151206', b, .7, .8, .7, at=.05, rel=.4), .45, .55))) for a, b in ((.3, .8), (3.66, 4.28), (7, .8))],
 # ---- what hit you
 'hk_claw': lambda: [layer((hp(cut('617019', a, .2, 1.5), 300), .6, 0), (lp(cut('504626', .37, .2, r), 900), .9, 0), (cut('182240', b, .2, .8), .45, .01)) for a, b, r in ((102.86, .45, 1.3), (12.8, 3.04, 1.5), (24.56, 12.39, 1.2), (.68, 14.96, 1.4))],
 'hk_plate': lambda: [layer((lp(cut('475221', 0, .3, r), 2500), 1, 0), (cut('182240', a, .25, .75), .6, 0)) for a, r in ((.12, 1.3), (6.09, 1.5), (12, 1.2), (19.1, 1.4))],
 'hk_blast': lambda: [layer((lp(cut('504626', .37, .7, r, rel=.3), 1200), 1, 0), (cut('179341', a, .7, 1.1, rel=.4), .4, .12), (rattle(i, .6, .3), .3, .04)) for i, (r, a) in enumerate(((.8, 7.35), (.9, 9.72), (.72, 11.4)))],
 # ---- menus and interface: keys, switches, relays
 'ui_nav': lambda: each(key(8, 1.1), lambda x, i: lp(fall(x, .022), 5200)),
 'ui_sel': lambda: [layer((x, 1, 0), (fall(cut('475195', a, .05, 1), .012), .35, .004)) for x, a in zip(relay(6, .09, 1.15), (3.04, 5.04, 8.04, 12.06, 19.07, 24.08))],
 'ui_tab': lambda: [layer((cut('403556', a, .1, 1), 1, 0), (fall(cut('475195', b, .06, .8), .02), .5, .035)) for a, b in ((12.45, 3.04), (15, 15.05), (13.15, 21.08), (16.01, 23.09))],
 'ui_conf': lambda: [layer((cut('131599', .31, .4, r, rel=.2), 1, 0), (cut('807384', a, .1), .4, .06)) for r, a in ((1, 34.4), (1.08, 66.74), (.94, 95.32))],
 'ui_err': lambda: [layer((lp(cut('451933', .19, .13, r), 2200), 1, 0), (lp(cut('451933', .19, .13, r * .9), 1800), 1, .095), (reson(cut('404049', 0, .13), [(147, 1), (156, .8)], 12), .5, .0)) for r in (.8, .85, .76)],
 'ui_off': lambda: [lp(cut('457037', a, .09, r), 5000) for a, r in ((.39, .8), (.39, .87), (.03, .74))],
 'ui_ready': lambda: [layer((cut('457037', .03, .09, r), 1, 0), (reson(cut('475195', a, .05), [(880, 1), (1319, .5), (1760, .3)], .07), .55, .03)) for r, a in ((1, 3.04), (1.05, 8.04), (.96, 24.08))],
 'ui_lock': lambda: [layer((cut('131599', .31, .4, r, rel=.2), 1, 0), (cut('451933', 1.61, .2, 1.1), .6, .03), (reson(cut('475195', a, .06), [(587, 1), (880, .8), (1175, .6), (1760, .3)], .1), .6, .045)) for r, a in ((1.1, 3.04), (1.16, 12.06), (1.05, 21.08))],
 'ui_done': lambda: [layer((cut('451933', 1.61, .25, r), 1, 0), (reson(cut('475195', a, .06), [(587, 1), (880, .7)], .09), .5, .05), (reson(cut('475195', a, .06), [(880, .8), (1175, 1), (1760, .3)], .13), .55, .19)) for r, a in ((1, 5.04), (1.05, 15.05), (.95, 25.08))],
 'ui_pick': lambda: [layer((cut('330635', a, .22, 1.05), .8, .03), (cloth(i, 1.2, .25), .7, 0), (cut('475195', b, .05), .4, .1)) for i, (a, b) in enumerate(((43.5, 8.04), (44.15, 19.07), (44.76, 23.09), (45.3, 3.04)))],
 'ui_buy': lambda: [layer((cut('131599', .31, .5, r, rel=.25), 1, 0), (cut('330635', 44.75, .45, 1.1), .6, .1), (cut('451933', 1.61, .2, .9), .8, .24)) for r in (.95, 1.03, .9)],
 'ui_tick': lambda: [fall(x, .012) for x in key(8, 1.5)],
 'ui_kill': lambda: [layer((fall(cut('475195', a, .05, .9), .014), 1, 0), (fall(cut('404049', 0, .1, 1.3), .03), .5, 0)) for a in (3.04, 8.04, 12.06, 21.08, 24.08)],
 'ui_crit': lambda: [layer((fall(cut('475195', a, .05, .75), .02), .8, 0), (reson(cut('182240', b, .1), [(1175, 1), (1760, .6)], .035), .5, 0), (lp(cut('404049', 0, .12), 900), .6, 0)) for a, b in ((3.04, .12), (12.06, 9.71), (21.08, 14.52))],
}
for i, f in enumerate((587, 698, 880, 1047)): # the four arrows (down, left, right, up): one relay, four pitches
    G[f'ui_code{i}'] = (lambda f, i: lambda: [layer((fall(x, .03), 1, 0), (reson(fall(x, .02), [(f, 1), (f * 2, .45), (f * 3, .15)], .045), .8, .001)) for x in relay(15, .1, [.94, 1, 1.05, 1.1][i])[i::4][:3]])(f, i)
if __name__ == '__main__':
    tot = 0; js = []
    for g, f in G.items():
        if ONLY and g not in ONLY: continue
        L = f() if g.startswith('g_') else [fin(x, over=2.6 if g.startswith('st_') else 1.6) for x in f()]; c = []
        slot = np.ceil((max(map(len, L)) / SR + .03) * 100) / 100; o = np.zeros(S(slot) * len(L)); p = os.path.join(OUT, 'pl_' + g)
        for i, x in enumerate(L):
            o[S(slot * i):S(slot * i) + len(x)] = x; tot += len(x) / SR
            s = np.abs(np.fft.rfft(x[:S(.3)])) ** 2; c.append((s * np.fft.rfftfreq(min(len(x), S(.3)), 1 / SR)).sum() / s.sum())
        (np.clip(o, -1, 1) * 32767).astype('<i2').tofile(p + '.raw')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', p + '.raw', '-c:a', 'libvorbis', '-q:a', '4', p + '.ogg'], check=True); os.remove(p + '.raw')
        js.append(f'{g}: [{len(L)}, {slot:g}]'); print(f'{g:12} {len(L):2} takes, {min(map(len, L)) / SR:.2f}-{max(map(len, L)) / SR:.2f} s, centroid {min(c):.0f}-{max(c):.0f} Hz, rms {20 * np.log10(min(rms(x) for x in L)):.0f}..{20 * np.log10(max(rms(x) for x in L)):.0f} dB')
    print(f'{tot:.0f} s, {tot * SR * 4 / 1e6:.1f} MB decoded'); print('{ ' + ', '.join(js) + ' }')
