"""The stingers. All but win and lose play over a running (ducked) score in D or in C, so they use only the notes both have: D G F Bb C, which is the motif's own head.
win = the Oath in D, compressed and brought home; lose = the Drop, slow, for one horn and cellos, falling the way it was written."""
from moments import *
from moments_boss import pipe
OUT = 'sounds/music/stings/'
def setup(S):
    B = desk(S); m = 's'
    return dict(low=B(m, .26, 1., hp=44, bells=((300, -2, .9),)), hrn=B(m, .42, 1.1, hp=90, bells=((2300, -2, .8),)), str=B(m, .42, .9, hp=80, bells=((2900, -4, .7),)), choir=B(m, .55, .8, hp=120, lp=4200), tpt=B(m, .5, .45, hp=250, lp=5200),
        big=B(m, .26, 1., hp=42, bells=((360, -2, .8),)), sub=B(m, 0, .6, hp=28, lp=150), tim=B(m, .35, .9, hp=50), sna=B(m, .35, .6, hp=170, lp=6500), metal=B(m, .45, .5, hp=250, lp=8000), pipes=B(m, .5, 1., hp=30, lp=3000), bell=B(m, .6, .5, hp=300, lp=6500))
def slam(b, t, v=1., f=70, n=4):
    b['big'].hit('taiko', t, v, 1.1, p=-5, players=n, skin=1.1); b['big'].hit('bigdrum', t, v, .9, p=-3); b['sub'].audio(sub(f, 34, 1.5, .3), t, .9 * v)
def chord(b, ps, t, l, c, g=1.):  # low brass, bottom to top
    for w, p, gg, pn in zip(('tuba', 'trombone', 'trombone', 'trombone'), ps, (.95, .85, .7, .6), (.1, .35, .5, .25)): b['low'].hold(w, p, t, l, c, 2, gg * g, pn, rel=.35)
def aah(b, ps, t, l, c, g=1., att=.1):
    for j, p in enumerate(ps): b['choir'].gm(52, p, t, l, c, gain=.6 * g, pan=(-.55, .4, -.15, .25)[j % 4], voices=3, att=att, rel=.8)
def win():
    S = Score(112, 4, 6, seed=81, loop=False); b = setup(S); up = lambda u: .82 + .14 * u
    mel = tune('D3 1.5,G3 .5,F#3 1,B3 1,A3 1.5,D4 .5,C#4 1,E4 1,F4 1.5,D4 .5,G4 1,E4 1,F#4 5'); line(b['hrn'], 'horn', mel, 0, up, players=5, gain=1.2, pan=-.25, width=.5, legato=.12, att=.025, rel=1.); line(b['str'], 'violins', mel, 0, up, 12, players=4, gain=1., pan=-.4, width=.4, legato=.2, att=.07, rel=1.1)
    line(b['hrn'], 'horn', mel[8:], 8, .9, 12, players=2, gain=.4, pan=0., legato=.12, rel=1.); line(b['low'], 'trombone', mel[4:], 4, .84, players=2, gain=.7, pan=.4, rel=.9)
    for t, p, l in [(8, 65, 1.4), (9.5, 62, .45), (10, 67, .95), (11, 64, .95), (12, 66, 4.6)]: b['tpt'].gm(56, p + 0, t, l, [(0, .85), (.3, .7), (1, .75)], gain=.8, pan=.2, voices=3, att=.02, rel=.7)
    line(b['str'], 'cello', tune('D3 2,B2 2,F#3 2,E3 1,G3 1,F3 2,G3 2,A3 5'), 0, .8, players=3, gain=.8, pan=.35, att=.08, rel=.9)
    v = [(0, .88), (.3, .66), (1, .86)]
    for t, l, ps in [(0, 1.9, (38, 50, 57, 62)), (2, 1.9, (43, 50, 55, 59)), (4, 1.9, (42, 50, 57, 62)), (6, 1.9, (45, 49, 57, 64)), (8, 1.9, (46, 53, 58, 62)), (10, 1.9, (48, 52, 55, 60)), (12, 1.4, (38, 50, 57, 62)), (13.5, .4, (38, 50, 57, 62)), (14, .9, (45, 50, 57, 62)), (15, .3, (38, 50, 57, 66)), (15.333, .3, (38, 50, 57, 66)), (15.667, .3, (38, 50, 57, 66)), (16, 1.6, (38, 50, 57, 66))]: chord(b, ps, t, l, v if t < 15 else .93)
    for t, l, ps in [(0, 4, (50, 57, 62, 66)), (4, 2, (50, 57, 62, 69)), (6, 2, (49, 57, 64, 69)), (8, 2, (53, 58, 65, 70)), (10, 2, (52, 60, 64, 67)), (12, 5, (54, 62, 66, 69))]: aah(b, ps, t, l - .1, [(0, .6 + .025 * t), (1, .66 + .025 * t)], 1.05)
    for t in (0, 4, 8, 12, 16): slam(b, t, .95 if t < 12 else 1., n=5)
    for t in (1.5, 2.5, 3, 3.5, 5.5, 6.5, 7, 7.5, 9.5, 10, 10.5, 11, 11.25, 11.5, 11.75, 14, 15, 15.333, 15.667): b['big'].hit('taiko', t, .66 + .02 * t, .7, p=-1, players=2, skin=.8)
    for t, p in [(0, 38), (2, 43), (3, 43), (4, 42), (6, 45), (7, 45), (8, 46), (10, 48), (12, 38), (16, 38)]: b['tim'].hit('timp', t, .9, .85, p=p, pan=-.2)
    b['tim'].roll('timp', 10.5, 1.45, .45, .95, .5, 8, p=45, pan=-.2); b['tim'].roll('timp', 13, 2.9, .3, .9, .45, 8, p=50, pan=-.2)
    for t0, l, a, z in [(2, 1.9, .3, .7), (6, 1.9, .4, .8), (10, 1.9, .4, .95), (14, 1.9, .3, .85)]: b['sna'].roll('snare', t0, l, a, z, .5, 8, pan=.1)
    for t, v in [(0, .8), (8, .8), (12, 1.), (16, .9)]: b['metal'].hit('crash', t, v, .6, pan=.3)
    for t, p in [(12, 74), (12.5, 78), (13, 81), (16, 74)]: b['bell'].gm(14, p, t, 3, [(0, .8), (1, .5)], gain=.5, pan=.3, voices=1, att=.004, rel=1.5)
    one(OUT + 'win.ogg', S, -14.5, tail=2.4, cut=12.)
def lose():
    S = Score(76, 4, 4, seed=82, loop=False); b = setup(S); mel = tune('D3 1,G3 .5,F3 .5,Bb3 1.5,A3 1,F3 .5,Eb3 1.25,D3 2.6'); f = lambda u: .62 - .2 * u
    line(b['hrn'], 'horn', mel, 0, f, players=1, gain=1.2, pan=-.15, legato=.2, att=.06, rel=1.4, detune=.02); line(b['str'], 'cello', mel, 0, lambda u: .58 - .2 * u, players=3, gain=.8, pan=.3, legato=.25, att=.12, rel=1.4)
    c = [(0, .55), (.5, .45), (1, .35)]
    for t, l, ps in [(0, 2, (38, 53, 57)), (2, 2.4, (43, 50, 58)), (4.4, 1.8, (39, 51, 55)), (6.25, 2.4, (38, 45, 50))]:
        for j, p in enumerate(ps): b['str'].hold('cello', p, t, l + .4, c, 3, .62, (.4, 0, -.35)[j], att=.25, rel=1.5)
    for t, l, p in [(2, 2.4, 62), (4.4, 1.8, 58), (6.25, 2.4, 57)]: b['str'].hold('violins', p, t, l + .4, [(0, .4), (.5, .45), (1, .25)], 4, .6, -.4, att=.4, rel=1.6)
    aah(b, (50, 57), 4.4, 4., [(0, .2), (.4, .42), (1, .15)], .7, .7); slam(b, 0, .72, 58, 3); b['tim'].hit('timp', 0, .6, .8, p=38); b['tim'].hit('timp', 4.4, .42, .7, p=39); slam(b, 6.25, .55, 52, 3); b['tim'].hit('timp', 6.25, .5, .8, p=38); b['bell'].gm(14, 50, 6.25, 3, [(0, .6), (1, .3)], gain=.6, voices=2, att=.004, rel=1.6)
    one(OUT + 'lose.ogg', S, -18., tail=2., cut=8.)
def drop():
    S = Score(100, 4, 3, seed=83, loop=False); b = setup(S); slam(b, 0, 1., 74, 5); b['tim'].hit('timp', 0, .9, .9, p=43); b['metal'].hit('crash', 0, .6, .4)
    chord(b, (31, 43, 50, 55), 0, 1.2, [(0, .92), (.3, .6), (1, .5)]); chord(b, (31, 43, 50, 58), 2.5, 2.4, [(0, .9), (.25, .62), (1, .3)])
    line(b['hrn'], 'horn', tune('D3 .75,G3 .25,F3 .5,Bb3 .5,D4 2.6'), .5, .84, players=4, gain=1.15, pan=-.25, legato=.1, rel=1.); line(b['str'], 'violins', tune('Bb3 .5,D4 2.6'), 2, .75, 12, players=3, gain=.7, pan=-.4, att=.06, rel=1.)
    for t, v in [(1.25, .5), (1.5, .66), (1.75, .6), (2, .75), (2.25, .8)]: b['big'].hit('taiko', t, v, .7, p=-1, players=2, skin=.9)
    b['sna'].roll('snare', 1.5, 1., .3, .85, .5, 8); slam(b, 2.5, .95, 70, 4); b['tim'].hit('timp', 2.5, .85, .8, p=43); one(OUT + 'drop.ogg', S, -15.5, tail=1.4, cut=4.6)
def objective():
    S = Score(108, 4, 3, seed=84, loop=False); b = setup(S); mel = tune('D3 .75,G3 .25,F3 .5,Bb3 1,D4 .5,C4 2.4')
    line(b['hrn'], 'horn', mel, 0, lambda u: .74 + .1 * u, players=4, gain=1.15, pan=-.25, legato=.12, rel=.9); line(b['str'], 'violins', mel, 0, lambda u: .62 + .14 * u, 12, players=3, gain=.8, pan=-.4, legato=.2, att=.06, rel=.9)
    for t, l, ps in [(0, 1.4, (43, 50, 58)), (1.5, 1.4, (46, 53, 62)), (3, 2.4, (41, 53, 60))]: chord(b, ps, t, l, [(0, .72), (.4, .58), (1, .4)], .9); b['tim'].hit('timp', t, .75, .8, p=ps[0], pan=-.2)
    aah(b, (53, 60, 65, 67), 3, 2.2, [(0, .6), (.4, .62), (1, .25)], .9); slam(b, 0, .75, 62, 3); slam(b, 3, .85, 64, 3); b['sna'].roll('snare', 2, .95, .3, .7, .45, 8)
    for t, p in [(3, 72), (3.25, 77), (3.5, 79)]: b['bell'].gm(14, p, t, 2, [(0, .7), (1, .4)], gain=.45, pan=.3, voices=1, att=.004, rel=1.2)
    one(OUT + 'objective.ogg', S, -17., tail=1.2, cut=3.9)
def boss():   # something the size of a street turns over: a sunk cluster rises, the ground answers three times
    S = Score(84, 4, 4, seed=85, loop=False); b = setup(S); r = S.rng
    for p, sl, pn, g in ((26, 0, 0, 1.1), (38, 0, -.2, .8), (43, 1, .3, .6), (50, 1, -.5, .55), (56, 2, .5, .45), (57, 5, -.3, .4)): b['pipes'].audio(pipe(p, 5.6, [(0, .45), (.42, .98), (.6, .8), (1, .25)], sl, r), 0, g, pn)
    b['sub'].audio(sub(80, 24, 3.2, .4), 0, 1.2); b['sub'].audio(rumble(r, 5.), 0, .5); slam(b, 0, .9, 66, 5)
    for t, v in ((2.5, 1.), (3.25, .82), (4, 1.)): slam(b, t, v, 72, 5); b['tim'].hit('timp', t, v, .9, p=38 if t != 3.25 else 44)
    for t, l, ps in ((0, 2.4, (38, 44, 50, 51)), (2.5, .6, (38, 50, 56, 57)), (3.25, .6, (39, 51, 57, 58)), (4, 2.4, (38, 44, 50, 56))): chord(b, ps, t, l, [(0, .3), (1, .98)] if t == 0 else [(0, .98), (.3, .75), (1, .4)], 1.1)
    for p, g in ((62, .9), (63, .7), (68, .7)): b['hrn'].hold('horn', p, 1, 1.5, [(0, .25), (1, .98)], 3, g, -.3, att=.2, rel=.1); b['hrn'].hold('horn', p, 4, 2.2, [(0, .95), (.3, .7), (1, .3)], 3, g, -.3, rel=.8)
    aah(b, (50, 56, 57, 63), .5, 2., [(0, .2), (1, .95)], 1., .5); aah(b, (50, 56, 62, 63), 4, 2., [(0, .95), (1, .4)], 1., .02); b['metal'].hit('crash', 2.5, .9, .5); b['metal'].hit('crash', 4, .8, .4)
    one(OUT + 'boss.ogg', S, -14.5, tail=1.6, cut=6.)
def bossdown():   # it falls for a bar and a half; then the motif stands up out of the dust
    S = Score(96, 4, 4, seed=86, loop=False); b = setup(S); r = S.rng
    for p, sl, pn in ((55, -13, -.4), (50, -12, .4), (43, -9, 0), (58, -17, .2)): b['pipes'].audio(pipe(p, 2.4, [(0, .95), (.5, .6), (1, .2)], sl, r), 0, .6, pn)
    slam(b, 0, 1., 84, 5); b['metal'].hit('crash', 0, .9, .6); b['sub'].audio(sub(60, 22, 3., .4), 1.5, 1.2); slam(b, 1.5, .95, 60, 5); b['sub'].audio(rumble(r, 3.), 1.5, .4)
    for t, v in ((.5, .75), (.75, .7), (1, .8), (1.25, .7), (2, .55), (2.25, .45)): b['big'].hit('taiko', t, v, .8, p=-3, players=3, skin=.9)
    mel = tune('D3 .75,G3 .25,F3 .5,Bb3 1.5,C4 .5,D4 1,F4 3.6'); line(b['hrn'], 'horn', mel, 2.5, lambda u: .76 + .18 * u, players=5, gain=1.2, pan=-.25, legato=.12, rel=1.2); line(b['str'], 'violins', mel[3:], 4, lambda u: .72 + .18 * u, 12, players=4, gain=.9, pan=-.4, legato=.2, att=.07, rel=1.2)
    for t, l, ps in [(4, 1.4, (43, 50, 58, 62)), (5.5, 1.4, (41, 53, 57 + 3, 65)), (7, 3.6, (34, 46, 53, 62))]: chord(b, ps, t, l, [(0, .84), (.4, .66), (1, .6)]); aah(b, tuple(p + 12 if p < 50 else p for p in ps), t, l, [(0, .7), (1, .75)], .95); b['tim'].hit('timp', t, .85, .85, p=ps[0] if ps[0] > 38 else 46, pan=-.2); slam(b, t, .85, 66, 4)
    b['sna'].roll('snare', 5.5, 1.45, .3, .9, .5, 8); b['metal'].hit('crash', 7, .85, .55, pan=.3); b['tim'].roll('timp', 6, .95, .4, .85, .5, 8, p=41); one(OUT + 'bossdown.ogg', S, -14.5, tail=2., cut=8.)
def make(_):
    for f in (win, lose, drop, objective, boss, bossdown): f()
