"""The Swarm front's score (see docs/audio/swarm.md). python3 tools/music/swarm.py [out=sounds/music/swarm] [wav=/tmp/swarm/wav] [only=a,b,c] [hits]
Three sections of 16 bars at 128 bpm (30 s): a = the theme over a march, b = the hive (pedal D, 5+5+6, flat seconds), c = broad, the theme at half speed, then a climb."""
import sys
from perf import *
ARG = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); OUT = ARG.get('out', 'sounds/music/swarm'); WAV = ARG.get('wav')
#            root  fifth colour  choir voicing (low to high)
CH = {'Dm': (38, 45, 41, (50, 57, 62, 65)), 'Bb': (34, 41, 38, (50, 58, 62, 65)), 'Gm': (31, 38, 34, (50, 58, 62, 67)), 'F': (29, 36, 33, (48, 57, 60, 65)), 'Eb': (39, 46, 43, (51, 58, 63, 67)),
      'Cm6': (36, 43, 45, (51, 57, 60, 67)), 'D5': (38, 45, 45, (50, 57, 62, 69)), 'Eb/D': (38, 46, 39, (51, 55, 58, 63)), 'Ab': (32, 39, 36, (51, 56, 60, 63)), 'Cm': (36, 43, 39, (51, 55, 60, 67)),
      'Asus': (33, 40, 38, (50, 57, 62, 64)), 'A': (33, 40, 37, (49, 57, 61, 64))}
FORM = {'a': ['Dm', 'Dm', 'Bb', 'Gm', 'F', 'Eb', 'Cm6', 'D5'] * 2,
        'b': ['Dm', 'Eb/D', 'Dm', 'Eb/D', 'Gm', 'Gm', 'Ab', 'Ab', 'Dm', 'Eb', 'F', 'Ab', 'Gm', 'Cm6', 'Eb', 'Eb'],
        'c': ['Bb', 'Bb', 'F', 'F', 'Gm', 'Gm', 'Asus', 'A', 'Eb', 'Eb', 'Gm', 'Bb', 'F', 'Cm', 'Asus', 'A']}
M = midi
def tune(s): return [(M(q.split()[0]), float(q.split()[1])) for q in s.split(',')]
THEME = tune('D3 1.5,G3 .5,F3 1,Bb3 1,A3 2.5,F3 .5,Eb3 1,D3 1.5,G3 .5,F3 1,C4 1,Bb3 2.5,A3 .5,G3 1,A3 1.5,D4 .5,C4 1,F4 1,Eb4 2.5,D4 .5,Bb3 1,A3 2,G3 1,Eb3 1,D3 4')
def line(bus, inst, notes, beat, dyn, shift=0, legato=.12, gain=1., **k):
    """a melody as a player phrases it: long notes swell, short ones are pickups, the peak of the phrase is loudest, and it breathes at the end"""
    ps = [p for p, _ in notes]; lo, hi = min(ps), max(ps); t = beat; end = beat + sum(d for _, d in notes); f = dyn if callable(dyn) else (lambda u: dyn)
    for i, (p, d) in enumerate(notes):
        if p > 0:
            v = f((t - beat) / (end - beat)) + .1 * ((p - lo) / max(1, hi - lo) - .5) - (.05 if d < 1 else 0) + (.03 if t % 4 == 0 else 0); last = i == len(notes) - 1
            c = [(0, v), (.35, v - .04), (1, v - (.32 if last else -.02))] if d >= 2 else [(0, v), (1, v - .05)]
            bus.hold(inst, p + shift, t, d + (0 if last else legato) - (.25 if last else 0), [(a, float(np.clip(b, .08, 1))) for a, b in c], gain=gain, **k)
        t += d
# ---------------------------------------------------------------- stems, one function each; X is the section letter
def setup(S):
    B = lambda stem, room, gain=1., **e: Bus(S, stem, room, (lambda y: eq(y, **e)) if e else None, gain)
    return dict(
        pad=B('bed', .5, .8, hp=70, lp=2600), solo=B('bed', .55, 1.15, hp=80), wrong=B('bed', .55, .8, hp=60, lp=3200), low=B('bed', .3, .9, hp=32, lp=500),
        syn=B('pulse', .03, 1., hp=40), heart=B('pulse', .2, 1., hp=36, lp=900),
        cel=B('strings', .16, 1., hp=70, bells=((2400, -3, .8), (220, 1.5, 1))), bas=B('strings', .12, .9, hp=45, lp=1500), vio=B('strings', .34, 1., hp=170, bells=((2800, -4, .7),)), trem=B('strings', .4, .8, hp=150, lp=4500),
        lowb=B('brass', .26, 1., hp=48, bells=((300, -2, .9), (1500, 1.5, .9))), hrn=B('brass', .36, 1., hp=85), th=B('theme', .36, 1., hp=90, bells=((2300, -2, .8),)), oct=B('theme', .38, .7, hp=180, bells=((3000, -4, .7),)), choir=B('theme', .5, .7, hp=130, lp=4200), metal=B('theme', .4, .7, hp=200, lp=7500),
        big=B('drums', .2, 1., hp=48, bells=((95, 1.5, 1.), (360, -2, .8), (2600, 3, .7))), mid=B('drums', .24, 1.1, hp=85, bells=((420, -2, .8), (3000, 3, .7))), sub=B('drums', .0, .55, hp=34, lp=140), tim=B('drums', .3, .9, hp=55), sna=B('drums', .3, .8, hp=170, lp=6500))
def bed(X, S, b):
    r = S.rng; F = FORM[X]
    # a drone that never quite sits still: D and A bowed in turn, swelling every two bars
    for i in range(8):
        v = [.34, .5, .4, .56][i % 4]; root = {'c': [46, 41, 43, 45, 51, 43, 41, 45], 'b': [38, 38, 43, 44, 38, 41, 43, 39]}.get(X, [38, 38, 41, 45, 38, 38, 41, 45])[i]; root = root - 12 if root > 45 else root
        b['pad'].hold('cello', root, i * 8, 8.6, [(0, v * .55), (.5, v), (1, v * .5)], players=2, gain=.75, pan=-.3, att=1.1, rel=1.4)
        b['pad'].hold('cello', root + (7 if X != 'b' else 12), i * 8 + 2, 7, [(0, v * .4), (.6, v * .95), (1, v * .4)], players=2, gain=.5, pan=.35, att=1.4, rel=1.4)
        b['low'].audio(filt(np.repeat((np.sin(2 * pi * hz(root if root < 44 else root - 12) * np.arange(int(4.2 * SR)) / SR) * np.sin(pi * np.linspace(0, 1, int(4.2 * SR))) ** 2 * .09).astype('float32')[:, None], 2, 1), 'lowpass', 300), i * 8, 1.)
    for i in range(0, 16, 2):  # far choir, one chord every two bars, only its open notes
        c = CH[F[i]][3]
        for j, p in enumerate((c[1], c[2])): b['pad'].gm(53, p, i * 4 + j * .5, 7.6, [(0, .2), (.45, .5), (1, .2)], gain=.33, pan=(-.4, .4)[j], att=1.6, rel=1.8)
    w = b['wrong']
    if X == 'a':
        line(b['solo'], 'horn', tune('D3 3,G3 1,F3 2,Bb3 2,A3 6'), 8, .5, players=1, gain=1., pan=.15, legato=.2, att=.09, rel=.7, detune=.02)   # the first notes of the theme, far off
        line(b['solo'], 'cello', tune('F3 2,Eb3 2,D3 5'), 45, .5, players=2, gain=.7, pan=-.25, legato=.25, att=.25, rel=1.)
        w.glide('violins', 'Bb4', 'A4', 24, 7, [(0, .2), (.5, .5), (1, .2)], .5, -.5); w.glide('violins', 'Eb5', 'D5', 25, 7, [(0, .2), (.6, .45), (1, .15)], .4, .5, wob=.12); w.glide('violins', 'A4', 'Ab4', 56, 6, [(0, .2), (.5, .4), (1, .2)], .4, .2)
        w.audio(throat(6.5, 52, r), 28, .55, -.35); w.audio(throat(5, 58, r, 22), 54, .5, .45); w.audio(air(6, r), 4, 0.14); w.audio(air(5, r, 140, 600), 38, 0.15)
    elif X == 'b':
        w.audio(throat(8, 46, r, 24), 2, .7, .3); w.audio(throat(6, 62, r, 31), 21, .5, -.5); w.audio(throat(9, 41, r, 19, .8), 34, .75, -.1); w.audio(throat(5, 55, r, 29), 56, .55, .5)
        for i, (p, q, t) in enumerate([('A4', 'Ab4', 8), ('Bb4', 'A4', 8.5), ('B4', 'Bb4', 9), ('Eb5', 'C5', 28), ('D5', 'B4', 28.7), ('F4', 'Gb4', 44), ('E4', 'Eb4', 44.6)]): w.glide('violins', p, q, t, 7, [(0, .15), (.55, .5), (1, .15)], .36, (-.7, 0, .7)[i % 3], wob=.18)
        line(b['solo'], 'cello', tune('D3 2,Eb3 1,D3 3'), 17, .55, players=1, gain=.8, pan=.2, att=.2, rel=.8); line(b['solo'], 'trombone', tune('F2 1.5,Eb2 .5,D2 5'), 50, .4, players=1, gain=.8, pan=-.3, att=.12, rel=.8)
        w.audio(air(7, r, 120, 500), 14, 0.19); w.audio(air(6, r), 47, 0.14)
    else:
        line(b['solo'], 'horn', tune('D3 6,G3 2,F3 4,Bb3 4,A3 10'), 0, .52, players=1, gain=1., pan=.15, legato=.3, att=.12, rel=.9, detune=.02)
        line(b['solo'], 'violins', tune('D5 4,C5 2,Bb4 2,A4 6'), 34, .42, players=2, gain=.6, pan=-.3, legato=.4, att=.5, rel=1.2)
        w.glide('violins', 'C#5', 'D5', 27, 6, [(0, .15), (.5, .45), (1, .2)], .4, .5); w.glide('cello', 'E3', 'Eb3', 53, 8, [(0, .2), (.6, .5), (1, .2)], .5, -.4, wob=.1); w.audio(throat(6, 49, r), 30, .5, .35); w.audio(air(7, r), 24, 0.15); w.audio(air(6, r), 56, 0.17)
PUL = {'a': ('X.oxo.xoX.oxo.xo', 'X.oxo.xoX.xoXoxo'), 'b': ('X.ooXo.oo.Xo.oxo', 'X.ooXo.ooXXo.oXo'), 'c': ('X...o...x...o.o.', 'X...o...x.o.o.x.')}
def pulse(X, S, b):
    r = S.rng; F = FORM[X]
    for bar, c in enumerate(F):
        R, V, C, _ = CH[c]; R = R + 12 if R < 34 else R; up = bar / 15 if X != 'c' else max(0, (bar - 6) / 9); pt = PUL[X if not (X == 'c' and bar >= 8) else 'a'][bar % 2]
        for i, s in enumerate(pt):
            if s == '.': continue
            p = R + 12 if i in (3, 11) and X == 'a' else (R + 1 if X == 'b' and i in (5, 14) else R); f = hz(p); v = {'X': 1., 'x': .74, 'o': .5}[s] * r.uniform(.92, 1.05)
            b['syn'].audio(pulse_note(f, .2 if s == 'X' else .13, (300 + 420 * up) * (.6 + .6 * v)), bar * 4 + i / 4, v * .9)
        # heartbeat: two soft low skins, the second one late
        b['heart'].hit('taiko', bar * 4, .72, .5, p=-9); b['heart'].hit('taiko', bar * 4 + (.75 if X != 'b' else 1.25), .55, .42, p=-10)
        if bar % 4 == 3: b['heart'].hit('taiko', bar * 4 + 3.5, .6, .4, p=-7)
        if X != 'c' or bar > 7:  # dry knocking, never on the beat
            for i in [(3, 10), (6, 13, 14), (2, 11), (7, 9, 15)][bar % 4]: b['heart'].hit('wood', bar * 4 + i / 4, r.uniform(.45, .75), .16)
# ostinato cells, 16 steps: 0 root, 5 fifth, c colour, e the flat second above, 8 octave, . rest; capitals of ACC are leaned on
OST = {'a': ('0080508c0080e080', '00805080c0805e80'), 'b': ('0e080' + '0e050' + '0e080c', '0e080' + '50e00' + 'c0e0e0'), 'c1': ('0.5.8.5.c.8.5.8.', '0.5.8.c.8.5.8.5.'), 'c': ('0580c0580850c058', '0580c058c8508c58')}
ACC = {'a': (0, 3, 6, 8, 11, 14), 'b': (0, 5, 10), 'c1': (0, 8), 'c': (0, 4, 8, 12)}
def strings(X, S, b):
    r = S.rng; F = FORM[X]; cel, bas, vio, tr = b['cel'], b['bas'], b['vio'], b['trem']
    for bar, c in enumerate(F):
        R, V, C, vo = CH[c]; lo = R + 12 if R < 38 else R; k = 'c1' if X == 'c' and bar < 8 else X; cell = OST[k][bar % 2]; tone = {'0': lo, '5': lo + 7, '8': lo + 12, 'c': lo + (C - R) % 12 + (12 if X != 'b' else 0), 'e': lo + 1}
        arc = .1 * np.sin(pi * (bar % 4 + .5) / 4) + (.06 if bar >= 8 else 0) - (.1 if k == 'c1' else 0)
        for i, s in enumerate(cell):
            if s == '.': continue
            hot = i in ACC[k]; v = (.86 if hot else .52 + .1 * (i % 2 == 0)) + arc + .05 * i / 16; p = tone[s]
            cel.spic(p, bar * 4 + i / 4, min(1, v), .95, -.38, players=2 if hot else 1, ring=.2 if hot else .13)
            if bar >= 8 and X != 'c' or X == 'c' and bar >= 10:   # violas join an octave up, answering between the accents
                cel.spic(p + 12, bar * 4 + i / 4, min(1, v - (.2 if hot else .06)), .55, .3, ring=.12)
            if hot: bas.spic(R + 12 if R < 31 else R, bar * 4 + i / 4, min(1, v), .9, .12, ring=.26)
        if k == 'c1': bas.hold('cello', lo, bar * 4, 4, [(0, .5), (.5, .62), (1, .5)], players=2, gain=.5, pan=.2, att=.2, rel=.3)
    V = lambda s, bt, d, sh=0, **k: line(vio, 'violins', tune(s), bt, d, sh, **{**dict(players=3, gain=.9, pan=-.45, width=.4, att=.14, rel=.3, legato=.2), **k})
    if X == 'a':   # a long counter-line that moves when the theme rests
        V('A4 6,G4 1,F4 1,F4 4,G4 2,Bb4 2,C5 4,Bb4 2,G4 2,A4 2,C5 1,Bb4 1,A4 3.6', 0, .55)
        V('D5 5,Eb5 1,D5 2,Bb4 3,C5 1,D5 4,F5 4,Eb5 2,G5 2,Eb5 2,D5 1,C5 1,D5 3.6', 32, .72)
        line(vio, 'cello', tune('F3 6,E3 1,F3 1,D3 4,D4 4,C4 4,Bb3 4,A3 4,A3 3.6'), 32, .62, players=3, gain=.8, pan=.35, att=.12, rel=.3, legato=.2)
    elif X == 'b':  # clusters that swell and sink, the hive inside the orchestra
        for t, ps in [(0, (69, 70)), (8, (69, 75)), (16, (67, 74)), (24, (68, 75)), (32, (74, 75)), (40, (72, 77)), (48, (70, 74)), (56, (70, 75, 79))]:
            for j, p in enumerate(ps): tr.gm(44, p, t, 7.4, [(0, .25), (.8, .85), (1, .5)], gain=.7, pan=(-.55, .45, 0)[j], att=.3, rel=.3)
        for t, p, q in [(6, 'A5', 'D5'), (14, 'Bb5', 'Eb5'), (30, 'C6', 'Ab4'), (46, 'Ab5', 'D5')]: vio.glide('violins', p, q, t, 2.4, [(0, .7), (1, .35)], .5, r.uniform(-.6, .6), .1, .4, 1.3)
        V('A4 2,D5 2,Bb4 2,Eb5 2,C5 2,F5 2,Eb5 4', 32, lambda u: .6 + .25 * u); V('G5 2,F5 2,Eb5 2,D5 2,Eb5 4,F5 3.8', 48, .85)
    else:
        V('F4 4,G4 2,A4 2,A4 6,C5 2,Bb4 4,C5 2,D5 2,E5 4,E5 3.6', 0, .52); line(vio, 'cello', tune('D4 6,C4 2,C4 8,D4 4,Eb4 4,D4 4,C#4 3.6'), 0, .5, players=3, gain=.75, pan=.35, att=.2, rel=.4, legato=.25)
        V('G4 4,Bb4 2,C5 2,D5 4,F5 4,F5 4,Eb5 2,G5 2,A5 4,A5 3.8', 32, lambda u: .58 + .38 * u); V('G4 4,Bb4 2,C5 2,D5 4,F5 4,F5 4,Eb5 2,G5 2,A5 4,A5 3.8', 32, lambda u: .5 + .38 * u, -12, pan=.2, gain=.7)
def stab(b, F, bar, steps, dyn, dur=.42):  # tuba, two trombones and horns in open voicing, short and heavy
    R, V, C, vo = CH[F[bar]]; lo = R if R > 32 else R + 12
    for i in steps:
        t = bar * 4 + i / 4; b['lowb'].hold('tuba', lo, t, dur, [(0, dyn), (.6, dyn - .08), (1, dyn - .3)], 1, 1., .1, rel=.12); b['lowb'].hold('trombone', lo + 12, t, dur, [(0, dyn), (1, dyn - .2)], 2, .85, .4, .2, rel=.12); b['lowb'].hold('trombone', lo + 19 if F[bar] not in ('Cm6',) else lo + 18, t, dur, [(0, dyn), (1, dyn - .2)], 1, .6, .55, rel=.12)
def brass(X, S, b):
    F = FORM[X]; L, H = b['lowb'], b['hrn']; T = lambda n, t, d, sh=-12, **k: line(L, 'trombone', n, t, d, sh, **{**dict(players=3, gain=1., pan=.4, width=.3, rel=.14), **k})
    U = lambda n, t, d, sh=-24, **k: line(L, 'tuba', n, t, d, sh, **{**dict(players=1, gain=.95, pan=.1, rel=.14), **k})
    if X == 'a':
        T(THEME[:8], 0, .8); U(THEME[:8], 0, .75); stab(b, F, 2, (6, 8, 14), .85); stab(b, F, 3, (0, 3, 6), .82)
        for bar, (p, q) in enumerate([(41, 53), (39, 51), (36, 48), (38, 50)]):  # held roots that lean into the next bar
            L.hold('tuba', p, 16 + bar * 4, 3.8, [(0, .6), (.3, .45), (1, .78)], 2, .9, .1); L.hold('trombone', q, 16 + bar * 4, 3.8, [(0, .6), (.3, .42), (1, .8)], 2, .75, .4); L.hold('trombone', q + 7 if bar != 2 else q + 6, 16 + bar * 4, 3.8, [(0, .5), (.3, .4), (1, .72)], 1, .6, .55)
        line(H, 'horn', tune('C4 1,A3 1,F3 1.5'), 17.5, .66, players=3, gain=.8, pan=-.35); line(H, 'horn', tune('Bb3 1,G3 1,Eb3 1.5'), 21.5, .7, players=3, gain=.8, pan=-.35)
        T(THEME[:8], 32, .92); U(THEME[:8], 32, .88); stab(b, F, 10, (6, 8, 14), .95); stab(b, F, 11, (0, 3, 6, 10, 12), .92)
        stab(b, F, 12, (0, 3, 6, 11, 14), .95); stab(b, F, 13, (0, 3, 6, 11, 14), .95); stab(b, F, 14, (0, 4, 8, 12), .95, .7)
        L.hold('tuba', 38, 60, 3.2, [(0, .95), (.3, .6), (1, .5)], 2, 1., .1); L.hold('trombone', 50, 60, 3.2, [(0, .95), (.3, .6), (1, .45)], 3, 1., .4); line(H, 'horn', tune('A3 1.5,C4 .5,D4 1.6'), 60, .85, players=3, gain=.8, pan=-.35)
    elif X == 'b':
        riff = [(0, 2, 0), (3, 1, 0), (5, 3, 1), (10, 2, 6), (13, 1, 5), (14, 2, 1), (16, 3, 0), (21, 1, 0), (22, 1, 0), (26, 2, -2), (28, 2, 1), (30, 2, 0)]
        for bar, root, d in [(0, 38, .74), (2, 38, .82), (4, 43, .82), (6, 44, .86)]:
            for st, ln, iv in riff:
                p = root + iv - (12 if root > 42 else 0); v = d + (.08 if st in (0, 10, 16) else 0); L.hold('trombone', p + 12, bar * 4 + st / 4, ln / 4 * .85, [(0, v), (1, v - .15)], 3, 1., .4, .3, rel=.1); L.hold('tuba', p, bar * 4 + st / 4, ln / 4 * .85, [(0, v), (1, v - .15)], 1, .95, .1, rel=.1)
        for t, p in [(6.5, 63), (14.5, 63), (22.5, 62), (30.5, 63)]: H.hold('horn', p, t, 1.3, [(0, .5), (1, .9)], 3, .8, -.35, att=.06); H.hold('horn', p - 6, t, 1.3, [(0, .5), (1, .88)], 2, .6, -.2, att=.06)  # tritone snarls
        for bar in range(8, 12): stab(b, F, bar, (0, 5, 10, 13), .9)
        T(tune('G3 2,Bb3 2,A3 2,G3 2,Bb3 3,G3 1,Bb3 2,C4 1.7'), 48, lambda u: .75 + .2 * u); U(tune('G3 4,C3 4,Eb3 4,Eb3 3.7'), 48, .82, -12); line(H, 'horn', tune('G3 1.5,C4 .5,Bb3 1,Eb4 1,D4 2.5,C4 .5,A3 1,G3 4,Bb3 3.7'), 48, .85, players=3, gain=.85, pan=-.35)
    else:
        for bar, (p, q, x) in enumerate([(34, 53, 58), (41, 53, 57), (43, 50, 58), (45, 52, 57)]):  # chorale: quiet, wide
            for w, (n, g, pn) in zip(('tuba', 'trombone', 'trombone'), ((p, .9, .1), (q, .75, .45), (x, .7, .3))): L.hold(w, n, bar * 8, 7.6, [(0, .42), (.5, .6), (1, .4)], 2, g, pn, att=.12, rel=.4)
        for bar in range(8, 14):
            R = CH[F[bar]][0]; R = R if R > 32 else R + 12; v = .6 + .055 * (bar - 8)
            L.hold('tuba', R, bar * 4, 3.7, [(0, v + .1), (.3, v - .1), (1, v + .1)], 2, .9, .1); L.hold('trombone', R + 12, bar * 4, 3.7, [(0, v + .1), (.3, v - .1), (1, v + .1)], 3, .85, .4); H.hold('horn', CH[F[bar]][3][1], bar * 4 + 1, 2.8, [(0, v - .1), (1, v + .15)], 3, .75, -.35, att=.08)
        for t, p, d in [(56, 57, .8), (57.5, 57, .82), (58, 57, .85), (59, 57, .9), (60, 57, .9), (60.75, 57, .9), (61.5, 57, .93), (62, 57, .95), (62.5, 57, .97), (63, 57, 1.)]:  # everyone on A, closer and closer
            L.hold('trombone', p, t, .42, [(0, d), (1, d - .2)], 3, .8, .4, rel=.1); L.hold('tuba', p - 24 + 12, t, .42, [(0, d), (1, d - .2)], 1, .9, .1, rel=.1); H.hold('horn', 62 if t < 60 else 61, t, .42, [(0, d), (1, d - .2)], 3, .7, -.35, rel=.1)
def theme(X, S, b):
    F = FORM[X]; th, oc, ch, me = b['th'], b['oct'], b['choir'], b['metal']; H = lambda n, t, d, sh=0, **k: line(th, 'horn', n, t, d, sh, **{**dict(players=5, gain=1.15, pan=-.25, width=.5, rel=.2), **k})
    V = lambda n, t, d, sh=12, **k: line(oc, 'violins', n, t, d, sh, **{**dict(players=4, gain=.9, pan=-.4, width=.5, att=.09, rel=.25, legato=.2), **k})
    def aah(bar, bars, d0, d1, gain=1., notes=None, up=False):
        for j, p in enumerate(notes or CH[F[bar]][3]): ch.gm(52, p, bar * 4, bars * 4 - .3, [(0, d0), (.7, d1), (1, d1 - .15)], gain=.62 * gain, pan=(-.55, .4, -.15, .2)[j % 4], voices=3, att=.12, rel=.45)
    for t in (0, 32): me.hit('crash', t, .8 if t else .95, .5, pan=.3)
    if X == 'a':
        H(THEME, 0, .82); H(THEME, 32, .95); V(THEME, 32, .9, gain=1.1); H(THEME, 32, .85, 12, players=3, gain=.6, pan=-.05); line(oc, 'cello', THEME, 0, .72, 12, players=3, gain=.75, pan=.3, att=.09, rel=.25, legato=.2); line(th, 'trombone', THEME[8:], 40, .85, 0, players=2, gain=.6, pan=.4, rel=.15)
        for bar in range(16): aah(bar, 1, .5 + .2 * (bar > 7), .68 + .2 * (bar > 7), .8 if bar < 8 else 1.)
        me.hit('rev', 28.2, .7, .3); me.hit('rev', 60.2, .8, .35)
    elif X == 'b':
        q = tune('D4 1.5,A3 .5,C4 1,G3 1,Ab3 2.5,C4 .5,D4 1,Eb4 5'); H(q, 0, .8); H(tune('G3 1.5,C4 .5,Bb3 1,Eb4 1,D4 2.5,Bb3 .5,Ab3 1,Ab3 3,C4 1,Eb4 3.4'), 16, .85)
        n = tune('A3 3,D4 1,Bb3 2,Eb4 2,C4 2,F4 2,Eb4 3.5'); H(n, 32, lambda u: .8 + .15 * u); V(n, 32, .8); n = tune('Bb3 2,D4 2,C4 2,Eb4 2,Bb3 3,Eb4 1,Eb4 2,F4 1.8'); H(n, 48, .95); V(n, 48, .9)
        for bar in range(0, 8, 2): aah(bar, 2, .3, .85, .9, {0: (50, 57, 62, 63), 2: (50, 57, 63, 68), 4: (50, 55, 62, 67), 6: (51, 56, 62, 68)}[bar])
        for bar in range(8, 12):  # men shouting on the accents
            for st in (0, 5, 10):
                for j, p in enumerate(CH[F[bar]][3]): ch.gm(52, p, bar * 4 + st / 4, .8, [(0, .95), (1, .6)], gain=.62, pan=(-.55, .4, -.15, .2)[j], voices=3, att=.02, rel=.2)
        for bar in range(12, 16): aah(bar, 1, .7, .9, 1.05)
        me.hit('rev', 28.2, .7, .3); me.hit('rev', 60.2, .8, .35)
    else:
        big = tune('D3 3,G3 1,F3 2,Bb3 2,A3 5,F3 1,G3 2,D3 3,G3 1,F3 2,C4 2,D4 4,C#4 2,E4 1.7'); H(big, 0, .68)
        up = tune('Eb4 3,D4 1,Bb3 2,G3 2,D4 3,C4 1,Bb3 2,D4 2,F4 3,Eb4 1,C4 2,Eb4 2,D4 4,C#4 3.7'); H(up, 32, lambda u: .78 + .2 * u); V(up, 32, lambda u: .7 + .25 * u); line(th, 'trombone', up, 32, lambda u: .65 + .25 * u, -12, players=2, gain=.7, pan=.4, rel=.2)
        for bar in range(0, 8, 2): aah(bar, 2 if bar < 6 else 1, .35, .6, .85)
        aah(7, 1, .5, .65, .85)
        for bar in range(8, 16): aah(bar, 1, .5 + .05 * (bar - 8), .62 + .045 * (bar - 8), 1.05)
        me.hit('rev', 28.2, .8, .4); me.hit('rev', 60.2, .95, .5)
DR = {'a': dict(big=('X..x..X...x.x...', 'X..x..X.x.xxX.x.'), mid=('..o..o..o.o..oxo', 'oxo.oxo.oxo.oxxX'), sna=('....X..g....X.gg', '..g.X..g.gg.X.xx')),
      'b': dict(big=('X....X....X..x..', 'X....X....X.xxX.'), mid=('..oo..xo.oo.o.xo', 'ooxoo.xoooo.xxxX'), sna=('....g.....g...gg', '...gg....g..xxXx'))}
def drums(X, S, b):
    F = FORM[X]; big, mid, sub, tim, sna = b['big'], b['mid'], b['sub'], b['tim'], b['sna']
    def tk(bus, bar, pt, gain, lift, pitch, n, w): bus.pat('taiko', bar, pt, gain, lift, p=pitch, players=n, width=w, skin=1.1 if bus is big else .8)
    root = lambda c: next(p for p in (CH[c][0] % 12 + 36, CH[c][0] % 12 + 48) if p >= 40)
    for bar in range(16):
        h = bar >= 8; odd = bar % 2; end = bar % 4 == 3
        if X in 'ab':
            d = DR[X]; tk(big, bar, d['big'][1 if end else 0], 1.1, 1 if h else .93, -4, 4, .5)
            for i, c in enumerate(d['big'][1 if end else 0]):
                if c == 'X': sub.audio(boom(74, 43), bar * 4 + i / 4, .8); big.hit('bigdrum', bar * 4 + i / 4, .95 if i == 0 else .8, .8, p=-2)
            tk(mid, bar, d['mid'][1 if odd else 0], .62, .8 + .12 * h, -1, 2, 1.1)
            if h or X == 'b' and bar >= 4: tk(mid, bar, 'ogooxgoooogoxgoo' if X == 'a' else 'ogogoxgogoxgogox', .4, .75, 4, 1, .1)
            if h or X == 'a' and bar >= 4: sna.pat('snare', bar, d['sna'][odd], .42, .9 if h else .75, players=2, width=.3, pan=.1)
            tim.hit('timp', bar * 4, .85, .8, p=root(F[bar]), pan=-.2)
            if odd: tim.hit('timp', bar * 4 + 3, .7, .7, p=root(F[bar]), pan=-.2); tim.hit('timp', bar * 4 + 3.5, .78, .7, p=root(F[bar]), pan=-.2)
        elif bar < 8:  # half time: a few huge strokes and a lot of air
            tk(big, bar, ('X.........o.....', 'x.......X.....oo')[odd], 1.15, .95, -5, 5, .6); big.hit('bigdrum', bar * 4, .85, .8, p=-3); sub.audio(boom(70, 38, 1.5), bar * 4, .75 if not odd else .45)
            tk(mid, bar, ('..g...o.g...o.xo', '..g.o.x...g.o.xx')[odd], .62, .8 + .02 * bar, 0, 2, 1.2); tim.hit('timp', bar * 4 + 2 * odd, .6, .7, p=root(F[bar]), pan=-.2)
            if bar in (6, 7): sna.roll('snare', bar * 4, 4, .3 + .12 * (bar - 6), .42 + .15 * (bar - 6), .35, pan=.1)
        else:
            u = (bar - 8) / 7; tk(big, bar, ('X..x..X.....x...', 'X..x..X...x.xxx.')[odd], 1.1, .85 + .15 * u, -4, 4, .5); big.hit('bigdrum', bar * 4, .9, .8, p=-2); sub.audio(boom(74, 41), bar * 4, .8); sub.audio(boom(74, 43), bar * 4 + 1.5, .55)
            tk(mid, bar, 'ogoxgoxgogoxoxox' if bar < 14 else 'xoxoxoxoxxxxXXXX', .55, .7 + .28 * u, 1, 2, 1.1); tim.hit('timp', bar * 4, .85, .8, p=root(F[bar]), pan=-.2)
            if bar < 14: sna.pat('snare', bar, ('....X..g..g.X.gg', '..g.X..g.gg.XgXx')[odd], .4, .75 + .2 * u, players=2, width=.3, pan=.1)
    if X == 'a': tim.roll('timp', 58, 1.9, .4, .85, .5, 8, p=41, pan=-.2)
    if X == 'b': tim.roll('timp', 62, 1.9, .5, .95, .5, 8, p=46, pan=-.2)
    if X == 'c': tim.roll('timp', 56, 7.7, .35, .98, .55, 8, p=45, pan=-.2); sna.roll('snare', 56, 7.8, .35, .95, .36, 8, pan=.1)
# ---------------------------------------------------------------- the mix
PARTS = ['bed', 'pulse', 'strings', 'brass', 'theme', 'drums']; STEMS = ['bed', 'pulse', 'drive', 'theme', 'drums']   # strings and low brass share the stem `drive` (memory)
TARGET = dict(bed=-24.5, pulse=-25.5, strings=-22.7, brass=-22.2, theme=-20.3, drums=-19.9)   # loudness of each stem over all sections, for a mix at -16
LEVELS = dict(calm=dict(bed=1.), tense=dict(bed=.85, pulse=.9, drive=.13), fight=dict(bed=.35, pulse=.9, drive=1., theme=.4, drums=.9), heavy=dict(bed=.25, pulse=.85, drive=.88, theme=1., drums=1.))
TRIM = {'a': dict(bed=1.12), 'b': dict(bed=.9), 'c': dict(pulse=1.1)}
def ride(x, s, y):  # the broad half of c is scored thin: the desk brings it up, and hands over to the climb
    if s in ('bed', 'pulse') or x == 'a' and s != 'theme': return y
    t = np.arange(len(y)) / SR / (4 * 60 / 128)
    if x == 'a': return y * np.interp(t, [0, 7, 8, 16], [1.3, 1.3, 1., 1.])[:, None]
    if x == 'b': return y * np.interp(t, [0, 3, 12, 13, 16], [1.12, 1.05, 1., .88, .85])[:, None]
    return y * np.interp(t, [0, 7, 8, 15, 16], [1.4, 1.4, 1.12, 1., 1.])[:, None]
def build(X):
    S = Score(128, 4, 16, seed=dict(a=11, b=23, c=37)[X]); b = setup(S)
    for f in (bed, pulse, strings, brass, theme, drums): f(X, S, b)
    return S
def stings():  # a fight breaks out / the last one falls. Only D, A and the flat second leaning on D, so they fit over any bar
    A = Score(128, 4, 2, seed=5, loop=False); b = setup(A)
    b['big'].hit('taiko', 0, 1., 1.2, p=-4, players=5, skin=1.1); b['big'].hit('bigdrum', 0, 1., 1., p=-2); b['sub'].audio(boom(80, 40, 1.6), 0, 1.); b['tim'].hit('timp', 0, .95, 1., p=38)
    for i, d in ((3, .7), (4, .8), (5, .75), (6, .9)): b['mid'].hit('taiko', i / 4, d, .8, p=0, players=2, skin=.8)
    b['big'].hit('taiko', 2, .95, 1.1, p=-4, players=4, skin=1.1); b['sub'].audio(boom(74, 40), 2, .7)
    for bt, dr, v in ((0, 1.2, .95), (2, 3.5, .9)):
        c = [(0, v), (.25, v - .25), (1, v - .5)]; b['lowb'].hold('tuba', 38, bt, dr, c, 2, 1.1, .1, rel=.5); b['lowb'].hold('trombone', 50, bt, dr, c, 3, 1.1, .4, rel=.5); b['hrn'].hold('horn', 57, bt, dr, c, 3, .8, -.35, rel=.5)
        b['lowb'].hold('trombone', 51 if bt == 0 else 57, bt, dr, c, 1, .5, .5, rel=.5)
    b['trem'].gm(44, 74, 0, 5, [(0, .8), (.3, .4), (1, .1)], gain=.7, rel=.8); b['trem'].gm(44, 75, 0, 1.8, [(0, .9), (1, .4)], gain=.6, rel=.2); b['metal'].hit('crash', 0, .85, .5)
    C = Score(128, 4, 4, seed=9, loop=False); b = setup(C)
    b['big'].hit('taiko', 0, .7, .8, p=-7, players=3, skin=.4); b['sub'].audio(boom(66, 38, 1.8), 0, .8); b['tim'].hit('timp', 0, .6, .8, p=38)
    b['pad'].hold('cello', 38, 0, 12, [(0, .7), (.3, .5), (1, .1)], 3, 1., -.2, att=.05, rel=2.); b['pad'].hold('cello', 45, 0, 12, [(0, .6), (.4, .5), (1, .1)], 3, .7, .3, att=.1, rel=2.)
    line(b['solo'], 'horn', tune('F3 1.5,Eb3 .5,D3 6'), 1, .62, players=2, gain=1.1, pan=-.1, legato=.2, att=.06, rel=1.2); b['wrong'].glide('violins', 'Bb4', 'A4', 1.5, 7, [(0, .4), (.4, .45), (1, .1)], .5, .4)
    for name, S, L in (('hit-enter', A, -14.5), ('hit-clear', C, -20)):
        y = sum(np.pad(x, ((0, 20 * SR - len(x)), (0, 0))) for x in (q.out() for q in S.buses)); pk = np.abs(y).max(1); y = y[:np.nonzero(pk > pk.max() * .002)[0][-1]]; f = int(.8 * SR); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
        y = limit(np.concatenate([y * 10 ** ((L - lufs(y)) / 20), np.zeros((SR, 2))]), .7)[:len(y)]; encode(y, f'{OUT}/{name}.ogg', 4.5); print('%s %.1f s  %.1f LUFS  peak %.2f' % (name, len(y) / SR, lufs(y), np.abs(y).max()))
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); stings()
    if 'hits' in sys.argv: sys.exit()
    secs = ARG.get('only', 'a,b,c').split(','); out = chain({x: build(x) for x in secs}); N = {x: len(out[x]['bed']) for x in secs}
    g = {}
    for s in PARTS:
        for x in secs: out[x][s] = ride(x, s, out[x][s]) * TRIM.get(x, {}).get(s, 1.)
        a = np.concatenate([out[x][s] for x in secs]); a = np.repeat(a.mean(1, keepdims=True), 2, 1) if s == 'pulse' else a
        g[s] = 10 ** ((TARGET[s] - lufs(a)) / 20)
    mixed = lambda x, st: sum(out[x][s] * l for s, l in LEVELS[st].items())
    for x in secs:
        for s in PARTS: out[x][s] = out[x][s] * g[s]
        out[x]['pulse'] = np.repeat(out[x]['pulse'].mean(1, keepdims=True), 2, 1); out[x]['drive'] = out[x].pop('strings') + out[x].pop('brass')
        for s in STEMS: out[x][s] = limit(out[x][s], .6 if s == 'drums' else .5).astype('float32')
    G = 10 ** ((-16 - lufs(np.concatenate([mixed(x, 'heavy') for x in secs]))) / 20); print('master %.2f dB' % (20 * np.log10(G)))
    os.makedirs(OUT, exist_ok=True)
    for x in secs:
        print(x, N[x], 'samples')
        for s in STEMS:
            y = out[x][s] = out[x][s] * G; print('   %-8s %6.1f LUFS  peak %.2f' % (s, lufs(y), np.abs(y).max()))
            encode(y[:, :1] if s == 'pulse' else y, f'{OUT}/{x}-{s}.ogg', 4.5)
            if WAV: os.makedirs(WAV, exist_ok=True); sf.write(f'{WAV}/{x}-{s}.wav', y, SR, subtype='FLOAT')
        for st in LEVELS: m = mixed(x, st); print('   = %-6s %6.1f LUFS  peak %.2f' % (st, lufs(m), np.abs(m).max()))
