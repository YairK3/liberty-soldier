"""The bridge of the Unbroken Oath before a drop. 72 bpm with rubato, 12 bars (40 s) a section, one stereo mix (the menu has a single level).
  a  Watch    a drone, the ship's clock, the motif in a far horn          b  Muster  the theme as a string chorale, a drum corps behind a bulkhead
  c  Names    piano and one cello; the enemies' intervals underneath      d  Oath    the theme in the major, still held back, then back into the dark"""
from moments import *
def setup(S):
    B = desk(S); m = 'mix'
    return dict(low=B(m, .3, .9, hp=30, lp=420), pad=B(m, .55, .85, hp=75, lp=3000), str=B(m, .45, 1., hp=80, bells=((2600, -4, .7), (240, -1.5, .9))), horn=B(m, .7, 1.15, hp=85), solo=B(m, .5, 1.1, hp=70, bells=((2500, -2, .8),)), far=B(m, .95, .7, hp=110, lp=3600),
        clock=B(m, .35, .55, hp=120, lp=5000), heart=B(m, .4, .9, hp=36, lp=700), keys=B(m, .6, .9, hp=70, lp=4800), drum=B(m, .7, .8, hp=60, lp=4200), hi=B(m, .7, .55, hp=300, lp=6000))
def drone(b, roots, v=.5):  # basses and a sine, breathing with the bars
    for i, (r, l) in enumerate(roots):
        t = sum(q for _, q in roots[:i]); n = int((l * 60 / 72 + 1.2) * SR); x = np.arange(n) / SR
        b['low'].audio((np.sin(2 * pi * hz(r) * x) + .3 * np.sin(4 * pi * hz(r) * x)) * np.sin(pi * np.linspace(0, 1, n)) ** .8 * .06, t, v * 1.6)
        b['low'].hold('cello', r if r >= 36 else r + 12, t, l + .4, [(0, v * .6), (.4, v), (1, v * .55)], players=2, gain=.7, pan=.25, att=.9, rel=1.2)
def clock(S, b, bars, dens=1.):  # the ship's clock: a soft tick on the beat, an uneven one behind it, nothing exact
    r = S.rng
    for bar in bars:
        for k in range(4):
            b['clock'].hit('wood', bar * 4 + k, r.uniform(.42, .52), .3, pan=.5 if k % 2 else .35)
            if dens > r.uniform() and k in (1, 3): b['clock'].hit('wood', bar * 4 + k + .75, r.uniform(.25, .36), .22, pan=-.45)
def heart(b, bars, v=.6, p=-9):
    for bar in bars: b['heart'].hit('taiko', bar * 4, v, .55, p=p); b['heart'].hit('taiko', bar * 4 + .75, v - .16, .45, p=p - 1)
def piano(b, notes, d=.5, gain=.9, pan=-.2):
    for t, p, l, v in notes: b['keys'].note('piano', p, t, l, v * d * 2, gain, pan + (M(p) - 60) / 90, human=.014, release=.9)
def bells(b, notes, gain=.3):
    for t, p, v in notes: b['hi'].gm(14, p, t, 3, [(0, v), (1, v * .5)], gain=gain, pan=.35, voices=1, att=.004, rel=1.5)
VOX = {'Dm': (50, 57, 64, 65), 'Bb': (46, 53, 62, 69), 'Gm': (43, 58, 62, 69), 'C': (48, 55, 64, 67), 'Dm7': (50, 57, 60, 65), 'Asus': (45, 57, 62, 64), 'A': (45, 57, 61, 64), 'F': (41, 57, 60, 65), 'Eb': (51, 58, 62, 67), 'Cm6': (48, 57, 63, 67), 'D5': (50, 57, 62, 69),
       'Eb/D': (50, 58, 63, 67), 'Ab': (44, 56, 60, 63), 'D': (50, 57, 62, 66), 'Bm': (47, 54, 62, 66), 'A2': (45, 57, 61, 64), 'G': (43, 59, 62, 66), 'Gm2': (46, 58, 62, 67)}
def strings(b, F, d, gain=.55, top=True):  # chorale: the voices enter one after another
    for i, (c, l) in enumerate(F):
        t = sum(q for _, q in F[:i])
        for j, p in enumerate(VOX[c]):
            v = d(t) if callable(d) else d; inst = 'cello' if p < 60 else 'violins'; bus = b['str']
            if j == 3 and not top: continue
            bus.hold(inst, p, t + j * .06, l + .35, [(0, v * .75), (.45, v), (1, v * .7)], players=3, gain=gain * (.8 if j == 3 else 1), pan=(.4, .15, -.25, -.5)[j], width=.3, att=.45, rel=.8)
def warp(b): return b - .16 * np.sin(2 * pi * b / 16) - .05 * np.sin(2 * pi * b / 4 + .6) + .05 * np.sin(.6)   # leans into the middle of every phrase, takes time at its end
def build(X):
    S = Score(72, 4, 12, seed=dict(a=41, b=42, c=43, d=44)[X]); S.warp = warp; b = setup(S); r = S.rng
    if X == 'a':
        drone(b, [(38, 8), (34, 8), (31, 8), (38, 8), (34, 4), (36, 4), (38, 8)]); clock(S, b, range(12), .5); heart(b, range(0, 12, 2), .55)
        F = [('Dm', 8), ('Bb', 8), ('Gm', 8), ('Dm', 4), ('Dm7', 4), ('Bb', 4), ('C', 4), ('Dm', 8)]
        strings(b, F, lambda t: .3 + .14 * np.sin(pi * t / 48), .5, top=False)
        line(b['horn'], 'horn', tune('D3 3,G3 1,F3 2,Bb3 2,A3 7'), 4, .46, players=1, gain=.95, pan=-.15, legato=.25, att=.1, rel=1.2, detune=.02)
        line(b['horn'], 'horn', tune('D3 3,G3 1,F3 2,C4 2,Bb3 5,A3 1,G3 2,A3 6'), 24, lambda u: .48 + .12 * np.sin(pi * u), players=2, gain=1., pan=-.15, legato=.25, att=.1, rel=1.2, detune=.03)
        line(b['hi'], 'violins', tune('A4 6,C5 2,D5 8,Bb4 4,A4 4'), 12, .3, players=3, gain=.9, pan=.3, legato=.5, att=.9, rel=1.4)
        b['far'].glide('violins', 'Eb5', 'D5', 40, 7, [(0, .15), (.4, .42), (1, .12)], .5, .5, wob=.08); b['far'].glide('violins', 'Bb4', 'A4', 41.5, 6, [(0, .15), (.5, .36), (1, .1)], .4, -.5)
        piano(b, [(0, 'D2', 6, .5), (16, 'G1', 6, .42), (32, 'Bb1', 5, .5), (22.5, 'D5', 3, .3), (23.5, 'A4', 3, .26), (44, 'A4', 3, .3), (45, 'D5', 3, .26)])
        pad(b['far'], 'gm:53', (57, 62), 24, 12, .15, .42, .3, 2., 2.5); b['far'].audio(air(6, r, 160, 700), 40, .07)
    elif X == 'b':
        F = [('Dm', 8), ('Bb', 4), ('Gm', 4), ('F', 4), ('Eb', 4), ('Cm6', 4), ('D5', 4), ('Bb', 4), ('C', 4), ('Dm', 6), ('D5', 2)]
        swell = lambda t: .36 + .2 * np.interp(t, [0, 16, 24, 32, 36, 41, 48], [0, .6, 1, .4, .8, 1, 0])
        strings(b, F, swell, .45); drone(b, [(38, 8), (34, 4), (31, 4), (41, 4), (39, 4), (36, 4), (38, 4), (34, 4), (36, 4), (38, 8)], .52)
        ph = lambda u: .5 + .18 * np.sin(pi * min(1, u * 1.15)); line(b['solo'], 'cello', DROP, 0, ph, players=4, gain=1.15, pan=.25, width=.4, legato=.18, att=.1, rel=.6)
        line(b['horn'], 'horn', DROP[8:], 8, lambda u: .42 + .16 * np.sin(pi * u), players=2, gain=.75, pan=-.25, legato=.18, att=.07, rel=.6)
        line(b['str'], 'violins', DROP[16:], 16, lambda u: .42 + .18 * np.sin(pi * u), 12, players=4, gain=.75, pan=-.4, legato=.25, att=.16, rel=.7)
        line(b['horn'], 'horn', tune('Bb3 1.5,C4 .5,D4 2,E4 2.5,D4 .5,C4 1,D4 7'), 32, lambda u: .5 + .14 * np.sin(pi * u), players=3, gain=1., pan=-.2, legato=.2, att=.08, rel=1.2)
        line(b['solo'], 'trombone', tune('F3 4,G3 4,A3 6'), 32, .38, players=2, gain=.7, pan=.4, legato=.2, att=.12, rel=1.)
        for bar in range(4, 11):  # the drum corps, far down the corridor
            b['drum'].pat('snare', bar, ('g..gg...g.ggg...', 'g..gg.g.o.gggggg')[bar % 2], .5, .8 + .03 * (bar - 4), players=2, width=.2, pan=.2)
        for bar in range(12): b['heart'].hit('timp', bar * 4, .42 + .16 * (3 < bar < 10), .7, p={34: 46, 31: 43, 36: 48, 39: 39, 41: 41}.get(VOX[F[0][0]][0] if bar < 2 else [38, 38, 34, 31, 41, 39, 36, 38, 34, 36, 38, 38][bar], 38), pan=-.2)
        clock(S, b, (0, 1, 2, 3, 10, 11), .3); pad(b['far'], 'gm:52', (57, 62, 65), 32, 13, .15, .42, .3, 1.8, 2.4); piano(b, [(0, 'D2', 5, .5), (16, 'F1', 5, .45), (28, 'D2', 5, .45), (40, 'D2', 6, .5)])
    elif X == 'c':
        drone(b, [(38, 16), (31, 8), (32, 4), (33, 4), (34, 4), (31, 4), (33, 8)], .42); heart(b, (0, 2, 3, 6, 7, 10), .5, -10)
        # the piano counts; every other phrase leans on the note next door (the Demand: C C Db C, here on D)
        piano(b, [(0, 'D2', 6, .5), (1, 'A3', 4, .34), (2, 'D4', 4, .4), (3, 'F4', 4, .36), (4, 'E4', 4, .42), (7, 'A3', 4, .3), (8, 'D2', 6, .46), (8, 'D4', 2, .42), (9, 'D4', 2, .36), (9.75, 'Eb4', 2, .42), (10.5, 'D4', 4, .4), (12, 'Ab3', 4, .4), (13.5, 'G3', 2, .34), (14, 'Eb3', 5, .4),
            (16, 'G1', 6, .5), (17, 'Bb3', 4, .36), (18, 'D4', 4, .4), (19, 'A4', 4, .42), (20, 'G4', 4, .4), (22, 'D4', 4, .32), (24, 'Ab1', 6, .46), (25, 'C4', 4, .36), (26, 'Eb4', 4, .4), (28, 'A1', 6, .5), (29, 'C#4', 4, .4), (30, 'E4', 4, .42),
            (32, 'Bb1', 6, .54), (33, 'D4', 4, .4), (34, 'F4', 4, .44), (35, 'A4', 4, .46), (36, 'G1', 6, .5), (37, 'D4', 4, .4), (38, 'Bb4', 4, .46), (40, 'A1', 7, .5), (41, 'D4', 4, .4), (42, 'E4', 4, .4), (43, 'A4', 5, .38), (46, 'C#4', 3, .3)], .5)
        line(b['solo'], 'cello', tune('A3 3,Bb3 1,A3 2,F3 2,G3 3,F3 1,Eb3 2,D3 2'), 2, .44, players=1, gain=1.2, pan=.2, legato=.25, att=.14, rel=1.1, detune=.01)
        line(b['solo'], 'cello', tune('D3 1.5,G3 .5,F3 1,Bb3 1,A3 3,G3 1,Ab3 2,C4 2,C#4 3,E4 1,D4 3,C4 1,Bb3 2,D4 2,E4 5'), 18, lambda u: .46 + .2 * np.sin(pi * u ** 1.3), players=1, gain=1.2, pan=.2, legato=.22, att=.12, rel=1.3, detune=.01)
        for t, ps, l in [(16, (55, 62), 8), (24, (56, 60), 4), (28, (57, 61), 4), (32, (58, 62, 65), 4), (36, (58, 62, 67), 4), (40, (57, 62, 64), 7)]: pad(b['str'], 'violins' if ps[0] > 57 else 'cello', ps, t, l, .2, .36, .45, .8, 1.2, 3)
        b['far'].glide('violins', 'Ab4', 'G4', 11, 6, [(0, .12), (.5, .4), (1, .1)], .5, -.5, wob=.1); b['far'].audio(throat(7, 46, r, 21, .3), 9, .12, -.4); line(b['far'], 'horn', tune('D3 2,G3 5'), 41, .4, players=1, gain=1., pan=-.5, att=.12, rel=1.6)
        bells(b, [(0, 'D5', .4), (16, 'G4', .34), (32, 'Bb4', .4)])
    else:
        F = [('D', 8), ('Bm', 4), ('A2', 4), ('G', 4), ('Gm2', 4), ('A', 4), ('D', 4), ('Bb', 4), ('Gm', 4), ('Dm', 4), ('Asus', 4)]
        d = lambda t: np.interp(t, [0, 12, 22, 27, 32, 40, 48], [.42, .52, .66, .66, .5, .42, .3])
        strings(b, F, d, .5); drone(b, [(38, 8), (35, 4), (33, 4), (31, 4), (34, 4), (33, 4), (38, 4), (34, 4), (31, 4), (38, 4), (33, 4)], .55)
        ph = lambda u: .56 + .16 * np.sin(pi * min(1, u * 1.1)); line(b['horn'], 'horn', OATH, 0, ph, players=4, gain=1.1, pan=-.2, width=.4, legato=.18, att=.06, rel=.7)
        line(b['str'], 'violins', OATH[16:], 16, lambda u: .5 + .16 * np.sin(pi * u), 12, players=4, gain=.9, pan=-.4, legato=.22, att=.14, rel=.9)
        line(b['solo'], 'cello', tune('F#3 4,A3 4,D4 3,C#4 1,C#4 4,B3 4,Bb3 4,C#4 2,E4 2,F#4 4'), 0, .48, players=3, gain=.8, pan=.35, legato=.25, att=.16, rel=.7)
        line(b['solo'], 'trombone', tune('D3 4,F#3 4,F#3 4,E3 4,D3 4,D3 4,E3 4,F#3 3.6'), 0, .42, players=2, gain=.6, pan=.45, legato=.15, att=.1, rel=.6)
        pad(b['far'], 'gm:52', (57, 62, 66), 14, 6, .15, .4, .32, 1.4, 1.4); pad(b['far'], 'gm:52', (58, 62, 67), 20, 4, .36, .5, .34, .6, .8); pad(b['far'], 'gm:52', (57, 61, 64), 24, 4, .46, .55, .34, .5, .8); pad(b['far'], 'gm:52', (57, 62, 66), 28, 5, .5, .4, .34, .4, 2.4, d2=.1)
        for bar in range(8): b['heart'].hit('timp', bar * 4, .5 + .03 * bar, .7, p=[38, 38, 47, 45, 43, 46, 45, 38][bar], pan=-.2)
        b['heart'].roll('timp', 25, 2.9, .2, .55, .45, 8, p=45, pan=-.2); b['drum'].hit('crash', 28, .4, .3, pan=.3)
        for bar in range(4, 7): b['drum'].pat('snare', bar, 'g..gg.g.g.gggggg', .5, .85, players=2, width=.2, pan=.2)
        line(b['horn'], 'horn', tune('D3 1.5,G3 .5,F3 1,Bb3 1,A3 4'), 35, .42, players=1, gain=.9, pan=-.4, legato=.25, att=.1, rel=1.5); clock(S, b, range(8, 12), .4)
        b['far'].glide('violins', 'F#4', 'F4', 31, 6, [(0, .3), (.4, .34), (1, .12)], .5, .4); piano(b, [(0, 'D2', 6, .55), (16, 'G1', 5, .5), (28, 'D2', 6, .55), (40, 'D2', 6, .42), (41, 'A4', 4, .3), (42, 'E5', 5, .28)]); bells(b, [(28, 'D5', .5), (40, 'A4', .34)])
    return S
def make(_): master('sounds/music/menu', {x: build(x) for x in 'abcd'}, dict(mix=-20.), dict(calm=dict(mix=1.)), 'calm', -20., top=.7, q=5, ease=.35)
