# Builds the sounds of the big moments (sounds/mo_*.ogg) from CC0 recordings: python3 -I tools/sound/moments.py <dir with freesound downloads, <id>.ogg> <repo>/sounds [group,...]
# Ids, authors and pages are in assets/credits/sounds-moments.md. The cutting helpers are the ones of foes.py (its part above the table G is run from here), so
# a line reads the same: cut(id, start, seconds, speed, speed at the end), layer((sound, gain, start), ...). A take marked `tell` ends exactly where the attack
# starts: js/01f-moments.js plays it at length / wind-up time. BIG = loudest 120 ms at -11 dBFS instead of -14.
import sys, os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'foes.py')).read(); exec(src.split('\nG = {')[0])
def write(n, x):
    p = os.path.join(OUT, f'mo_{n}.ogg'); pad = 0
    subprocess.run(['ffmpeg', '-y', '-nostdin', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '/dev/stdin', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libvorbis', '-q:a', '4', p], input=x.astype(np.float32).tobytes(), check=True)
    S = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); c = np.cumsum(S) / S.sum(); q = [int(f[np.searchsorted(c, v)]) for v in (.1, .5, .9)]
    e = np.convolve(x * x, np.ones(2205) / 2205, 'same'); on = np.nonzero(np.abs(x) > np.abs(x).max() * .1)[0][0] / SR
    print(f'{n:12s} {len(x) / SR:5.2f}s L{20 * np.log10(rms(x)):6.1f} pk{20 * np.log10(np.abs(x).max()):5.1f} f10/50/90 {q} onset{on * 1000:4.0f}ms loudest at {e.argmax() / SR:.2f}s', flush=True)
def big(x, tail=.02, db=-11, tell=False): # like fin, a little louder, keeps low end down to 28 Hz
    x = hp(x if tell else tight(x, .03), 28); t = 10 ** (db / 20); x = x * t / rms(x); pk = .84
    for _ in range(4): a = np.abs(x); k = .5; x = np.where(a > k, np.sign(x) * (k + (pk - k) * np.tanh((a - k) / (pk - k))), x); x = x * min(t / rms(x), 1.35)
    x = x * min(1, pk / np.abs(x).max()); return env(x, .001, tail)
def full(x, r=1, s=0, d=None): x = load(x); return bend(x[int(s * SR):int((s + d) * SR) if d else None], r)
def pad(x, d): n = int(d * SR); return np.r_[x, np.zeros(max(0, n - len(x)))][:n] # exactly d seconds
def tell(x, d, k=.45): return env(pad(x, d) * np.linspace(.15, 1, int(d * SR)) ** k, .02, .035) # a wind-up of exactly d seconds: no tail behind it
def echo(x, t=.32, g=.4, n=5, f=1400): # a far valley: darker with every return
    o = np.r_[x, np.zeros(int(t * n * SR * 1.1))]; y = x
    for i in range(1, n): y = lp(y, f, 1); k = int(t * i * (1 + .07 * i) * SR); o[k:k + len(y)] += y * g ** i
    return o
hoof = [2.46, 5.25, 8.9, 15.33, 18.12, 21.77]
boom = lambda i=0, r=.7: sat(cut('622737', hoof[i % 6], .9, r, at=.001, rel=.5), 3) # a giant's stomp
def crash(i, r=1): return cut(['703247', '703248', '587443', '587443'][i % 4], [0, 0, 2.45, 10.8][i % 4], [2.2, 2.4, 1.5, 2.7][i % 4], r, rel=.6)
ghit = lambda i, r=1, d=1.1: cut('870786', [.05, 6.82, 13.15, 22.5, 27.85, 32.15, 36.98][i % 7], d, r, rel=.5) # a steel cage struck with a hammer
wind = lambda s, d, r=1: cut('527431', s, d, r, at=.3, rel=.3)
burner = lambda s, d, r=1, r1=None: cut('243763', s, d, r, r1, at=.05, rel=.1)
jet = lambda s, d, r=1, r1=None: cut('205581', s, d, r, r1, at=.05, rel=.15)
steam = lambda i, d=1, r=1: cut('457294', [.02, 6.8, 9.3, 11.2][i % 4], d, r, rel=d * .6)
hyd = lambda i, d=.45, r=1: cut('212941', [.35, 1.05, 3.1, 4.7, 5.5, 7.8][i % 6], d, r, rel=.06)
creak = lambda s, d, r=1, r1=None: cut('172411', s, d, r, r1, at=.05, rel=.2)
bendm = lambda s=.35, d=2.8, r=1, r1=None: cut('556714', s, d, r, r1, at=.02, rel=.4)
fog = lambda d=4, r=1, r1=None: cut('636075', .3, d, r, r1, at=.12, rel=.4)
ship = lambda d=4.5, r=1, r1=None: cut('726544', 1.95, d, r, r1, at=.12, rel=.5)
didg = lambda s, d, r=1, r1=None: cut('173923', s, d, r, r1, at=.12, rel=.3)
dragon = lambda s, d, r=1, r1=None: sat(cut('479380', s, d, r, r1, at=.05, rel=.4), 2)
quake = lambda s, d, r=1: cut('438689', s, d, r, at=.2, rel=.5)
rocks = lambda s, d, r=1: cut('438687', s, d, r, at=.05, rel=.5)
data = lambda i, d=.3: hp(cut('438896', [60.85, 61.95, 63.4, 75.4, 88.9, 90.9, 94.3][i % 7], d, 1, at=.004, rel=.02), 500)
squelch = lambda r=1: whole('524205', r)
def modem(s, d, r=1): return hp(cut('346112', s, d, r, at=.01, rel=.02), 400)
far = lambda x, f=700: lp(x, f, 1)
# the Diapason speaks in organ pipes: a didgeridoo (64.7 Hz), a fog horn and stacked octaves / fifths of them, on D like its music
PD = 36.71 * 2 / 64.7
def pipes(s, d, notes=(1, 1.5, 2, 3), r1=1, a=.25): # one breath through several pipes: root D2, fifth, octave, twelfth; r1 = where the pitch slides to
    o = np.zeros(int(d * SR))
    for j, n in enumerate(notes): x = pad(bend(load('173923')[int((s + j * 7) * SR):int((s + j * 7 + d * n * PD * max(1, r1) + .5) * SR)], n * PD, n * PD * r1), d); o += norm(x) * [1, .55, .6, .35, .3][j]
    return env(o, a, min(.4, d * .2))
G = {
 # ---- the drop
 'launch': lambda: [big(layer((cut('184935', .05 + i * 2.4, .8, .75), .7, 0), (cut('406197', .33, 1.1, .7), 1, .22), (boom(i, .8), .9, .24), (fall(burner(8 + i * 5.3, 1.6, .7), .8), .9, .26), (fall(jet(20 + i * 9, 2, .8, .45), .9), .5, .26)), .5) for i in range(2)],
 'brake': lambda: [big(tell(layer((swell(burner(s, .8, .85, 1.15), .7), 1, 0), (swell(hp(jet(30 + i * 8, .8, .7, 1.1), 300), .7), .6, 0), (swell(cut('488127', 11 + i, .8, .6), 1), .22, 0)), .8), .03, -12, True) for i, s in enumerate((8.6, 17.3))],
 'impact': lambda: [big(layer((boom(i, .62), 1.2, 0), (crash(i, .8), .8, .01), (cut('406197', .35, 1.1, .5), .8, 0), (cut('879267', 0, 2, .8, rel=1), .6, 0), (ghit(2 + i, .5, 1.2), .3, .02)), .6, -10) for i in range(2)],
 'hatch': lambda: [fin(layer((click(i, .6), 1, 0), (click(i + 2, .55), 1, .09), (fall(steam(i, .9, .85), .35), .8, .1), (cut('336888', 1.25 + i * 4.2, .8, .8), 1, .2), (cut('425089', .1, .6, .8), .7, .42))) for i in range(2)],
 'settle': lambda: [fin(layer((fall(steam(i + 1, 1.4, .7), .6), .5, 0), (fall(lp(rocks(33.9 + i * 4, 2.5, .9), 2500), 1), .35, .1), *[(drop((i * 3 + j) % 8, 1.7 + .15 * (j % 3), .18), .34 * .82 ** j, t) for j, t in enumerate((.7, 1.05, 1.6, 2.0, 2.75, 3.3, 4.2))])) for i in range(2)],
 # ---- radio: no words, only the machines talking
 'call': lambda: [fin(layer((squelch(.9), .7, 0), (modem(2, .5), .55, .16), (data(1, .3), .6, .72), (modem(9, .22, 1.25), .5, 1.08), (click(0, .8), .8, 1.36), (squelch(1.2), .5, 1.4)))],
 'chirp': lambda: [fin(layer((click(i), .6, 0), (data(i, .22), .7, .03), (modem(3 + i * 4, .12, 1.2 + i * .1), .4, .28))) for i in range(4)],
 'tick': lambda: [fin(layer((click(i, .55), 1, 0), (fall(lp(thud(i, 1.8), 220), .07), 1.1, 0))) for i in range(4)],
 'clock': lambda: [big(far(echo(ship(3.4, .5), .45, .4), 900), .8, -14)],
 'depart': lambda: [big(layer((far(echo(layer((ship(4.6, .5), 1, 0), (fog(4.5, .56), .7, .1)), .5, .45), 800), 1, .5), (swell(lp(jet(5, 3, .4, .55), 700), 1.2), .5, 0), (fall(lp(jet(30, 5, .55, .3), 600), 2.2), .6, 6.6), (squelch(.8), .25, 0), (modem(6, .4, .8), .14, .2)), 1.5, -14)],
 'lastlife': lambda: [fin(layer((squelch(.8), .7, 0), (cut('264995', 2.85, .9, .62, .4), .5, .15), (lp(thud(1, .9), 300), 1.3, .14), (lp(thud(1, .8), 300), 1.1, .95), (fall(cut('760335', 23.8, .9, .8), .4), .3, .9)))],
 'lost': lambda: [fin(layer((cut('760335', 23.6, 1.1, .9, .7), .8, 0), (modem(12, .9, .8), .35, .1), (fall(cut('760335', 9.7, 1.4, .8, .45), .8), .7, 1.1), (squelch(.7), .8, 2.5)))],
 'heart': lambda: [fin(layer((sat(lp(cut('455089', a, .3, 1.9), 260), 3), 1, 0), (sat(lp(cut('455089', a + .37, .26, 1.9), 260), 3), .62, .23))) for a in (.15, 1.83, 5.27, 8.12)],
 # ---- the Heron
 'wash': lambda: [big(layer((swell(wind(63 + i * 8, 1.4, 1.1), .6), .9, 0), (fall(wind(71 + i * 3, 2.4, 1.2), 1.4), 1, 1.2), (cut('156906', 74 + i * 7, 3.3, .85, .7, at=.4, rel=1), .8, 0), (fall(hp(rocks(18.5, 2, 1.4), 900), .7), .3, 1.1)), 1) for i in range(2)],
 'touch': lambda: [big(layer((boom(1, 1), 1, 0), (cut('475221', 0, .35, .5), .6, 0), (creak(17.7, .9, .55), .5, .05), (fall(hyd(1, .9, .6), .5), .6, .08), (cut('336888', 1.4, .6, .7), .6, .02)), .4, -12)],
 'ramp': lambda: [fin(layer((cut('346856', 6.3 + i * .9, .9, 1.45), .7, 0), (hyd(i, .6, .8), .8, 0), (cut('346856', 1.85, .45, .75), 1, .56), (cut('475221', 0, .35, .7), .7, .57))) for i in range(2)],
 'board': lambda: [fin(layer(*[(cut('398937', a, .3, 1), .7, t) for a, t in ((.2, 0), (.9, .3))], (cut('336888', 1.35, .8, .85), 1, .62), (hyd(2, .5, 1), .5, .45)))],
 'takeoff': lambda: [big(layer((cut('156906', 4.2, 4.6, .8, 1.02, at=.5, rel=1.8), 1, .2), (jet(8, 4.4, .55, 1.05), .55, 0), (fall(wind(71, 3, 1.1), 1.4), .5, .3), (cut('156906', 76, 4, 1, .8, at=1, rel=2.8), .7, 3.2)), 2)],
 'hgun': lambda: [fin(layer(*[(lp(whole(f'gunRifle_{(i + j) % 2}' if os.path.exists(f'{OUT}/gunRifle_1.ogg') else 'gunRifle_0', .74 + .03 * j), 5200)[:int(.4 * SR)], 1, j * .11) for j in range(3)], *[(coin(i + j, 1.4, .2), .12, .3 + j * .1) for j in range(2)])) for i in range(3)],
 # ---- arrivals
 'cantor': lambda: [big(layer((swell(env(sum(norm(cut('437973', 25.8 + j * .05, 2.2 * q * .5, q * .5, q * .53, at=.3, rel=.2))[:int(2 * SR)] * g for j, (q, g) in enumerate(((.5, 1), (.75, .8), (1, 1), (1.2, .7), (1.5, .5)))), .3, .3), .5), 1, 0), (dragon(11, 2.6, .62, .5), .8, 1.7), (boom(2, .6), .7, 1.75)), .8)],
 'titan': lambda: [big(layer((boom(0, .6), 1, 0), (lp(rocks(8, .9, .7), 1500), .3, .05), (boom(1, .56), 1.2, .95), (dragon(40.7, 3.6, .72, .55), 1, 1.35), (lp(cut('506716', 38.9, 2, .5), 900), .4, 2)), 1)],
 'prime': lambda: [big(layer((cut('476943', .5, 1.8, .55, .9), .8, 0), (fog(2.6, .62), .9, 1.1), (ghit(3, .5, 1.4), .7, 1.05), (hyd(4, 1, .55), .5, .6)), .8)],
}
DI = {
 # ---- the Diapason, heard through the ground
 'wake': lambda: [big(layer((lp(quake(2.3, 4.2, .75), 700), 1, 0), (pipes(30, 3.6, (1, 1.5, 2)), .8, .9), (swell(lp(rocks(18, 3, .7), 1500)), .5, .4), (dragon(40.8, 3, .55, .45), .7, 2.4)), 1.2)],
 'groan': lambda: [big(lp(layer((pipes(20 + i * 12, 2.4, (1, 2, 3), .84), 1, 0), (dragon(16 + i * 11.6, 2, .45, .4), .6, .3), (quake(25 + i * 2, 1.6, .6), .5, 0)), 520), .7, -14) for i in range(3)],
 # attack tells, 1.5 s: the lunge is rock tearing towards you and rising; the rearing is a chord drawing breath
 'tell': lambda: [big(tell(layer((swell(rocks(s, 1.5, .8), .9), 1, 0), (swell(lp(cut('336023', .3 + i * .6, 1.45, .7, 1, rel=.03), 900), .7), .9, 0), (swell(dragon(34.3 + i * .3, 1.45, .6, 1), 1.3), .6, 0)), 1.5), .03, -12, True) for i, s in enumerate((20.8, 24.9, 47.3))],
 'rear': lambda: [big(tell(layer((swell(pipes(25 + i * 9, 1.5, (1, 1.5, 2, 3, 4), 1.33, .1), .9), 1.1, 0), (swell(lp(quake(56.5, 1.5, .8), 600), .6), .7, 0), (swell(cut('506716', 28.9, 1.3, .7), 1), .3, .1)), 1.5), .03, -12, True) for i in range(2)],
 'erupt': lambda: [big(layer((boom(i, .5), 1.1, 0), (crash(i, .62), 1, 0), (cut('675740', 1.2 + i * 6.3, 1.9, .85), .7, 0), (dragon([.3, 40.8, 8.8][i], 2.3, .74, .58), .95, .22), (fall(rocks([34.6, 39.6, 46][i], 2.4, .8), 1.2), .45, .5)), .8, -10) for i in range(3)],
 'roar': lambda: [big(layer((dragon(s, 2, .68, .5), 1, 0), (pipes(33 + i * 8, 2, (2, 3, 4), .9, .06), .75, .04), (sat(cut('479814', 12.95 + i * 6.4, 1.6, .5, .42), 1.5), .35, 0)), .5) for i, s in enumerate((.35, 11.6, 51.9))],
 'dive': lambda: [big(layer((boom(i + 2, .52), 1.1, 0), (crash(i + 1, .7), .85, 0), (fall(lp(rocks([18.2, 34.4, 24.3][i], 2.4, .65), 1800), 1), .7, .1), (lp(cut('336023', .4, 2, .6), 800), .6, .1)), .8, -10) for i in range(3)],
 'inhale': lambda: [fin(tell(layer((swell(cut('506716', a, .45, .85, 1.15, rel=.02), .8), 1, 0), (swell(cut('479792', b, .45, .6, .8, rel=.02), .8), .5, 0)), .45)) for a, b in ((44.4, 2.1), (33.4, 7.6))],
 'spit': lambda: [big(layer((cut('672378', a, .6, .55), 1, 0), (cut('641046', 0, .7, .7), .6, .04), (dragon(1 + i, .6, .85, .7), .5, 0), (fall(cut('382313', 28.4 + i * .3, .8), .35), .25, .1)), .2, -13) for i, a in enumerate((.8, 4.3, 16))],
 'slam': lambda: [big(layer((boom(4, .5), 1.2, 0), (crash(1, .75), .7, 0), (fall(wind(71.5, 1.6, .8), .5), .5, .02), (dragon(40.9, 1.4, .8, .65), .6, .12)), .6, -10)],
 'hurt': lambda: [big(layer((dragon(s, .95, .95, .66), 1, 0), (snap(i, .5), .5, 0), (pipes(40 + i * 5, .8, (3, 4), .8, .03), .4, .02)), .2, -13) for i, s in enumerate((.6, 15.9, 22, 52.1))],
 'crack': lambda: [big(layer((snap(i, .32), 1, 0), (cut('213578', [3.15, 5.3, 12.35][i], 1.1, .8), 1, .02), (cut('521955', [.98, 2.35, .73][i], .7, .55), .6, .06), (dragon([28, 36.9, 4.1][i], 1.7, .7, .5), .9, .3), (sq(i, .5), .5, .1)), .5, -11) for i in range(3)],
 'weak': lambda: [fin(layer((sq(i, .7), .8, 0), (fall(pipes(20 + i * 3, .42, (4, 6), 1.12, .003), .16), 1, 0), (snap(i, .8), .4, 0))) for i in range(5)],
 'plate': lambda: [fin(layer((cut('431019', 0, .3, .55 + .07 * i), 1, 0), (snap(i, .55), .4, 0), (fall(cut('521955', [0, .6, .98, 1.7, 2.15][i], .2, .8), .1), .3, .02))) for i in range(5)],
 'sink': lambda: [big(layer((lp(cut('336023', .3 + i, 3.2, .55, .4, rel=2), 1100), 1, 0), (fall(rocks([12.9, 45.9][i], 2.8, .8), 1.4), .5, 0), (lp(pipes(50, 2.2, (1, 2), .75), 400), .45, .3)), 1.4, -13) for i in range(2)],
 'die': lambda: [big(layer((dragon(40.7, 3.2, .62, .34), 1.1, 0), (pipes(30, 4.6, (2, 3, 4, 5), .42, .05), .9, .1), (pipes(60, 3.4, (1, 1.5), .5, .4), .8, 1.2), (snap(1, .35), .6, 0), (boom(0, .45), 1.1, 1.35), (crash(1, .55), .8, 1.35), (sq(2, .45), .5, 1.4), (fall(rocks(24.3, 4, .7), 2.4), .4, 1.6), (lp(cut('506716', 38.9, 2.4, .42), 700), .35, 4)), 1.6, -10)],
 'bone': lambda: [big(layer((lp(boom(i, .8), 500), 1, 0), (cut('336023', .6 + i, .9, .7), .5, 0), (snap(i, .45), .3, .02)), .4, -13) for i in range(3)], # a plate of the falling body meeting the ground
}
ES = {
 # ---- the Escheat: every step is a building coming down on its corner
 'step': lambda: [big(layer((boom(i, [.55, .6, .52, .57, .63][i]), 1.25, 0), (cut('475221', 0, .35, .38 + .03 * i), .9, 0), (ghit(i, .42, .9), .45, .01), (cut('468094', .02, .38, .7), .5, .03), (fall(crash(i % 2, .8), .5), .45, .02), (fall(steam(i, .5, .8), .2), .18, .2)), .5, -11) for i in range(5)],
 'lift': lambda: [fin(tell(layer((hyd(i, .42, .62), 1, 0), (swell(creak([1.2, 18, 21.6, 28.6][i], .42, .7), .5), .5, 0)), .42)) for i in range(4)],
 'wake': lambda: [big(layer((cut('476943', 1.55, 1.2, .5, .75), .8, 0), (cut('476943', 3.15, 1.2, .55), .7, 1.5), (ship(3, .6, .62), 1.1, 1.3), (fog(3, .72), .7, 1.36), (ghit(3, .4, 1.4), .7, 1.28), (fall(burner(1, 3, .6), 1.8), .7, .8)), 1, -10)],
 'horn': lambda: [big(layer((ship(2.2, r, r * 1.02), 1, 0), (fog(2.2, r * 1.2), .6, .04), (fall(steam(i + 1, 1.2, .8), .6), .3, 0)), .7, -12) for i, r in enumerate((.6, .54))],
 'spin': lambda: [big(tell(layer((swell(cut('401968', a, .5, 1.1, 2.6, rel=.02), .7), 1, 0), (swell(cut('476943', .1, .5, 1, 1.9, rel=.02), .7), .8, 0), (click(i, .6), .8, 0)), .5), .02, -13, True) for i, a in enumerate((6, 12.5, 18))],
 'gun': lambda: [big(env(layer((whole('gunDmr_0', r), 1, 0), (EL('hbolt', r + .25), .7, 0), (lp(thud(i, 1.6), 400), .7, 0), (cut('475221', 0, .3, 1.1), .25, .02))[:int(.55 * SR)], .001, .3), .2, -13) for i, r in enumerate((.6, .55, .64, .58))],
 'alarm': lambda: [big(tell(layer(*[(cut('726544', 2.3 + j * .5, .3, [1.1, 1.1, 1.1][j], at=.01, rel=.04), 1, j * .42) for j in range(3)], (hyd(i + 1, 1.25, .6), .7, .02), (swell(creak(3 + i * 5, 1.25, .5), .6), .5, 0), (click(i, .5), .8, 0)), 1.3), .03, -12, True) for i in range(2)],
 'open': lambda: [big(layer((cut('336888', 1.4 + i * 4.1, 1, .6), 1, 0), (cut('475221', 0, .35, .45), .8, .02), (fall(burner(13.5, 1.6, .7), .8), 1, .05), (fall(steam(i, 1.3, .8), .5), .5, .1), (hyd(i, .8, .7), .4, .1)), .5) for i in range(2)],
 'close': lambda: [big(layer((hyd(i + 3, .55, .8), .6, 0), (cut('336888', 1.45 + i * 4.1, .8, .55), 1, .42), (cut('475221', 0, .35, .4), 1, .45)), .3, -13) for i in range(2)],
 'turn': lambda: [big(layer((creak([5, 8.4, 11.5][i], .9, .42), .8, 0), (hyd(i + 1, .6, .5), .6, 0), (cut('475221', 0, .35, .55), .6, .2)), .4, -14) for i in range(3)],
 'ring': lambda: [fin(layer((fall(ghit(i, [.8, .9, 1, .7, .75][i], .5), .12), 1, 0), (cut('620077', [.08, .68][i % 2], .3, .7), .8, 0))) for i in range(5)],
 'weak': lambda: [fin(layer((ghit(3 + i % 4, 1.5 + .1 * (i % 3), .35), .8, 0), (fall(hiss(i, .4), .15), .6, .01), (EL('boom' if 0 else 'metalhit', .7), .8, 0), (zap(i, .25), .6, .01), (fall(burner(14 + i * .1, .3, 1.2), .15), .7, .02))) for i in range(5)],
 'groan': lambda: [big(layer((bendm(.35 + i * .6, 1.6, .55, .48), 1, 0), (creak(6 + i * 3, 1.5, .4), .6, .1), (steam(i, .8, .7), .25, .3)), .6, -13) for i in range(3)],
 'crack': lambda: [big(layer((cut('675740', 1.4 + i * 6.2, 1.2, 1), .8, 0), (crash(2 + i % 2, .7), 1, 0), (bendm(.4 + i * .5, 1.8, .6, .45), .8, .25), (fall(steam(i, 2, .9), 1), .6, .15)), .7) for i in range(3)],
 'gundie': lambda: [big(layer((cut('674908', .1, 1.6, 1.1), .9, 0), (crash(3, .8), 1, .05), (cut('476943', 3.2, 1.2, 1, .3, rel=.4), .7, .1), (ghit(2, .5, 1), .6, .75)), .5)],
 'fall': lambda: [big(layer((boom(1, .5), 1, 0), (bendm(.35, 2.9, .72, .4), 1.1, .1), (creak(3, 3, .5, .3), .8, .3), (cut('476943', 3.2, 1.2, .8, .25, rel=.4), .6, 0), (burner(2, 2.4, .6), .4, .2)), .8, -11)],
 'hull': lambda: [big(layer((boom(0, .45), 1.2, 0), (crash(1, .6), 1, 0), (cut('475221', 0, .35, .3), 1, 0), (ghit(4, .35, 1.3), .5, .03)), .8, -10)],
 'tower': lambda: [big(layer((boom(3, .42), 1.3, 0), (cut('438528', 19.4, 6, .85, rel=3), 1, 0), (crash(0, .5), .9, 0), (crash(3, .6), .7, .4), (cut('712918', .9, 1.4, .6), .8, 0), (ghit(5, .35, 1.2), .4, .6), (crash(2, .55), .4, 1.6), (fall(burner(1, 6, .6), 4), .4, 1.2), *[(drop(j, .7, .4), .16, 3 + j * .55) for j in range(5)]), 2.5, -10)],
}
G.update({'di_' + k: f for k, f in DI.items()}); G.update({'es_' + k: f for k, f in ES.items()})
def seg(k, a, d, r=1): return bend(load(k)[int(a * SR):int((a + d) * SR)], r)
# longest a take of each group may last (s): it fades over the last 40 % (memory: a second is 0.19 MB decoded)
LAST = dict(launch=2.4, impact=2.3, hatch=1.3, settle=4.8, clock=5, depart=9, lost=3, wash=3.4, touch=1.3, board=1.4, takeoff=6, cantor=4.2, titan=4.6, prime=3.6, di_wake=5, di_groan=3, di_erupt=2.8, di_roar=2.6, di_dive=2.4, di_spit=.8,
  di_slam=2.2, di_hurt=.95, di_crack=2, di_weak=.42, di_plate=.35, di_sink=3.2, di_die=7, di_bone=.8, es_step=1.5, es_wake=4.6, es_horn=2.8, es_gun=.4, es_open=1.7, es_close=1.2, es_turn=1.1, es_ring=.42, es_weak=.5, es_groan=2, es_crack=2.2,
  es_gundie=2.2, es_fall=2.6, es_hull=2.2, es_tower=7)
def last(x, d): return x if not d or len(x) <= d * SR else env(x[:int(d * SR)], .0005, d * .4)
LOOPS = { # seamless
 'lp_fall': lambda: level(loopof(seg('527431', 70.6, 7.4, 1.15))) [:int(5.6 * SR)] + .5 * level(loopof(hp(seg('488127', 9.5, 7, .75), 300)))[:int(5.6 * SR)] + .7 * level(loopof(lp(seg('438689', 57, 6.4, .8), 260)))[:int(5.6 * SR)],
 'lp_rotor': lambda: level(loopof(seg('156906', 74, 7.5), .4), 1.5) + 0,
 'lp_turb': lambda: loopof(seg('205581', 20, 5.5, .8), .5) + 0,
 'lp_farheli': lambda: level(loopof(lp(seg('333505', 36, 8, .9), 900)), 1.5) + 0,
 'lp_di_quake': lambda: (lambda n: level(loopof(lp(seg('438689', 56.5, 7.5, .7), 500), 1), 1)[:n] + .7 * level(loopof(lp(seg('336023', .3, 3.6, .42), 700)))[:n] + .4 * bed(7.6, [lp(x, 1600) for x in (rocks(18.4, 1, .6), rocks(24.8, .9, .7), rocks(35, 1.1, .6), rocks(46, .9, .8))], 5, 12)[:n])(int(7.6 * SR)),
 'lp_di_drone': lambda: (lambda n: sum(level(loopof(seg('173923', 34 + j * 8, 8.6 * q * PD * 1.02 + .7, q * PD), .7), 1)[:n] * g for j, (q, g) in enumerate(((1, 1), (1.5, .35), (2, .6), (3, .3)))))(int(7.6 * SR)),
 'lp_di_grind': lambda: (lambda n: level(loopof(seg('336023', .3, 3.6, .72)))[:n] + .5 * bed(4.3, [cut('213578', a, .4, .7) for a in (3.1, 5.3, 6.95, 10.15, 13.4, 15.6)], 9, 26)[:n] + .4 * level(loopof(lp(seg('260130', 8, 5.4, .7), 2000)))[:n])(int(4.3 * SR)),
 'lp_es_engine': lambda: (lambda n: level(loopof(lp(seg('156362', 60, 7, .55), 1400)))[:n] + .8 * level(loopof(seg('31566', 4, 9, 1)))[:n] + .25 * bed(8, [hyd(j, .5, .6) for j in range(4)] + [cut('475221', 0, .3, .5)], 4, 8)[:n])(int(8 * SR)),
 'lp_es_belly': lambda: level(loopof(seg('243763', 2, 7.4, .85)), .6) + 0,
}
if __name__ == '__main__':
    names = lambda n: not ONLY or n in ONLY
    for n, f in G.items():
        CUR = n
        if names(n):
            for i, x in enumerate(f()): write(f'{n}_{i}', last(x, LAST.get(n)))
    for n, f in LOOPS.items():
        CUR = n
        if names(n): x = f(); x = hp(np.r_[x, x], 28)[len(x):]; x = x / np.sqrt((x * x).mean()) * .1; x = np.where(np.abs(x) > .5, np.sign(x) * (.5 + .2 * np.tanh((np.abs(x) - .5) / .2)), x); write(n, x)
    if not ONLY: open('/tmp/moments/used.txt', 'w').write('\n'.join(sorted(k for k in USED if k.isdigit())))
