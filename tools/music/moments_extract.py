"""The last minute on the pad. 144 bpm, 18 bars = 30.0 s a section (8 + 8 bars and a two-bar climb), so the 60 s countdown is exactly a + b.
D minor and its relative major F share every chord: the ostinato runs in the dark one, the Oath breaks through in the bright one (stem `theme`, level `last`).
  a  the Oath in long notes over 16 bars, everything under it doubling its pace      b  eight dark bars, then the Oath at full speed with a canon"""
from moments import *
F_ = {  # root, voicing (low to high)
    'Bb': (34, (46, 53, 58, 62, 65)), 'F': (41, (48, 53, 57, 60, 65)), 'Dm': (38, (50, 53, 57, 62, 65)), 'C': (36, (48, 55, 60, 64, 67)), 'Bbm': (34, (46, 53, 58, 61, 65)), 'Gm': (43, (50, 55, 58, 62, 67)), 'Eb': (39, (51, 55, 58, 63, 67)), 'Csus': (36, (48, 53, 55, 60, 65)), 'Asus': (33, (45, 52, 57, 62, 64)), 'A': (33, (45, 52, 57, 61, 64)), 'Gm7': (43, (50, 53, 58, 62, 67))}
FORM = {'a': ['Dm', 'Bb', 'F', 'F', 'Dm', 'Dm', 'C', 'C', 'Bb', 'Bb', 'Bbm', 'Bbm', 'C', 'C', 'F', 'Dm', 'Eb', 'Csus'], 'b': ['Dm', 'Dm', 'Gm', 'Bb', 'Dm', 'Eb', 'Gm7', 'A', 'Bb', 'F', 'Dm', 'C', 'Bb', 'Bbm', 'C', 'Dm', 'Bb', 'Csus']}
OF = tr(OATH, 3)   # the Oath in F
BIG = [(p, d * 2) for p, d in OF]
def setup(S):
    B = desk(S)
    return dict(syn=B('pulse', .04, 1., hp=38), clk=B('pulse', .12, .9, hp=300, lp=5500), heart=B('pulse', .15, 1., hp=36, lp=700),
        cel=B('strings', .16, 1., hp=75, bells=((2400, -3, .8), (220, 1.5, 1))), bas=B('strings', .12, .9, hp=45, lp=1500), vio=B('strings', .34, 1., hp=190, bells=((2800, -5, .7),)), trem=B('strings', .4, .7, hp=170, lp=4200), warm=B('strings', .45, .9, hp=85, lp=2600),
        lowb=B('brass', .26, 1., hp=48, bells=((300, -2, .9), (1500, 1., .9))), hrn=B('brass', .36, 1., hp=95),
        th=B('theme', .36, 1., hp=95, bells=((2300, -2.5, .8),)), oct=B('theme', .38, .8, hp=200, bells=((3000, -5, .7),)), choir=B('theme', .5, .75, hp=130, lp=4000), metal=B('theme', .4, .6, hp=200, lp=7000),
        big=B('drums', .2, 1., hp=46, bells=((95, 1.5, 1.), (360, -2, .8), (2600, 2, .7))), mid=B('drums', .24, 1.1, hp=85, bells=((420, -2, .8), (3000, 2, .7))), sub=B('drums', .0, .36, hp=34, lp=140), tim=B('drums', .3, .9, hp=55), sna=B('drums', .3, .8, hp=170, lp=6500), fx=B('drums', .4, .7, hp=120, lp=6000))
low = lambda r: r + 12 if r < 35 else r
def heat(X, bar): return min(1., bar / 16) * .5 + (.5 if X == 'b' else .12)   # how far the minute has run
def pulse(X, S, b):
    r = S.rng; F = FORM[X]
    for bar in range(18):
        R = low(F_[F[bar]][0]); h = heat(X, bar)
        for i in range(16):   # eighths driving, sixteenths creeping in as the clock runs down; every third one leans
            if i % 2 and (h < .4 or r.uniform() > h * 1.1) and bar < 16: continue
            lean = i in (0, 3, 6, 8, 11, 14); v = (1. if i == 0 else .82 if lean else .52) * r.uniform(.93, 1.05); p = R + (12 if i in (6, 14) else 7 if i == 11 and bar % 2 else 0)
            b['syn'].audio(pulse_note(hz(p), .15 if lean else .1, 240 + 620 * h * (.7 + .5 * v)), bar * 4 + i / 4, v)
        for i in range(8 if h > .45 else 4):  # the clock on the pad: tick, tock
            st = i / 2 if h > .45 else i; b['clk'].hit('wood', bar * 4 + st, (.72 if st % 1 == 0 else .5) + .15 * h, .42 if st % 2 == 0 else .34, p='claves' if st % 2 == 0 else 'woodblock', human=.002)
        b['heart'].hit('taiko', bar * 4, .8, .5, p=-8); b['heart'].hit('taiko', bar * 4 + .5, .6, .42, p=-9)
        if bar % 2: b['heart'].hit('taiko', bar * 4 + 2.5, .62, .4, p=-8)
OST = ('0580c8580580c858', '0580c85805c8c858'); LEAN = (0, 3, 6, 8, 11, 14)
def strings(X, S, b):
    F = FORM[X]
    for bar in range(18):
        root, vo = F_[F[bar]]; lo = low(root); third = 3 if F[bar] in ('Dm', 'Gm', 'Bbm', 'Gm7') else 5 if 'sus' in F[bar] else 4; tn = {'0': lo, '5': lo + 7, '8': lo + 12, 'c': lo + 12 + third}; h = heat(X, bar)
        arc = .1 * np.sin(pi * (bar % 4 + .5) / 4) + .16 * h
        for i, s in enumerate(OST[bar % 2]):
            hot = i in LEAN; v = min(1, (.76 if hot else .44 + .06 * (i % 2 == 0)) + arc); b['cel'].spic(tn[s], bar * 4 + i / 4, v, .95, -.38, players=2 if hot else 1, ring=.17 if hot else .12)
            if h > .4: b['cel'].spic(tn[s] + 12, bar * 4 + i / 4, max(.2, v - (.08 if not hot else .16)), .3 + .3 * h, .32, ring=.11)
            if hot: b['bas'].spic(lo if lo < 40 else lo - 12 if lo > 45 else lo, bar * 4 + i / 4, min(1, v), .85, .12, ring=.24)
    V = lambda s, bt, d, sh=0, **k: line(b['vio'], 'violins', tune(s), bt, d, sh, **{**dict(players=3, gain=.85, pan=-.45, width=.4, att=.12, rel=.3, legato=.2), **k})
    if X == 'a':   # one long climbing voice, answered underneath by the cellos
        V('A4 4,Bb4 4,C5 6,A4 2,D5 6,F5 2,E5 4,G5 4', 0, lambda u: .42 + .22 * u); V('F5 6,D5 2,F5 4,Db5 4,E5 6,G5 2,F5 4,D5 4,Eb5 4,F5 2,G5 1.8', 32, lambda u: .58 + .24 * u)
        line(b['warm'], 'cello', tune('D3 2,E3 1,F3 1,G3 2,F3 2,A3 6,C4 2,F3 4,A3 4,G3 4,C4 4,D4 4,Bb3 4,Db4 6,Bb3 2,C4 4,E4 4,C4 4,A3 4,Bb3 4,C4 3.8'), 0, lambda u: .44 + .26 * u, players=3, gain=.8, pan=.35, att=.12, rel=.35, legato=.2)
    else:   # tremolo that swells every four bars, then the line above the Oath
        for t, ps in [(0, (69, 74)), (8, (70, 74)), (16, (69, 77)), (20, (70, 79)), (24, (70, 77)), (28, (69, 73))]:
            for j, p in enumerate(ps): b['trem'].gm(44, p, t, 8 if t < 16 else 4, [(0, .3), (.85, .8), (1, .55)], gain=.6, pan=(-.5, .45)[j], att=.25, rel=.3)
        V('D5 3,E5 1,F5 4,D5 3,F5 1,Bb4 4,A4 3,D5 1,G5 4,F5 4,E5 4', 0, lambda u: .48 + .26 * u); V('D5 4,C5 4,F5 4,E5 4,D5 4,Db5 4,E5 4,F5 4,F5 4,G5 3.8', 32, lambda u: .62 + .26 * u)
        line(b['warm'], 'cello', tune('D3 1.5,G3 .5,F3 1,Bb3 1,A3 4,G3 3,Bb3 1,D4 4,A3 4,G3 4,F3 4,E3 2,C#4 2,Bb3 4,A3 4,A3 4,G3 4,F3 4,F3 4,G3 4,A3 4,Bb3 4,C4 3.8'), 0, lambda u: .5 + .24 * u, players=3, gain=.8, pan=.35, att=.12, rel=.35, legato=.2)
def brass(X, S, b):
    F = FORM[X]; L, H = b['lowb'], b['hrn']
    for bar in range(18):
        root, vo = F_[F[bar]]; lo = root if root > 32 else root + 12; h = heat(X, bar); d = .56 + .32 * h
        hold = X == 'a' and bar < 8 and bar % 2 == 0 or X == 'b' and bar in (0, 2, 4)
        if X == 'a' and bar < 8 and not hold: continue
        if hold or X == 'a' and bar in (8, 10): L.hold('tuba', lo, bar * 4, 7.6 if X == 'a' and bar != 0 else 3.8, [(0, d), (.35, d - .16), (1, d + .12)], 2, .85, .1, rel=.2); L.hold('trombone', lo + 12 if lo < 40 else lo + 7, bar * 4, 7.6 if X == 'a' and bar != 0 else 3.8, [(0, d), (.35, d - .18), (1, d + .12)], 2, .75, .42, rel=.2)
        elif not (X == 'a' and bar in (9, 11)) :
            for i, ln in (((0, .7), (3, .5), (6, .45), (8, .7), (11, .5), (14, .45)) if bar >= 14 or bar in (7,) else ((0, 1.2), (6, .45), (11, .8)) if bar % 2 else ((0, 1.2), (6, .9))):   # short, off the beat, pushing
                t = bar * 4 + i / 4; v = d + (.08 if i == 0 else 0); L.hold('tuba', lo, t, ln * .85, [(0, v), (1, v - .2)], 1, .95, .1, rel=.1); L.hold('trombone', lo + 12, t, ln * .85, [(0, v), (1, v - .2)], 2, .75, .4, .2, rel=.1); L.hold('trombone', next(p for p in vo if p > lo + 13), t, ln * .85, [(0, v - .04), (1, v - .22)], 1, .55, .55, rel=.1)
    U = lambda s, t, d: line(H, 'horn', tune(s), t, d, players=3, gain=.85, pan=-.35, rel=.16)   # the pilots' call: two rising notes and a third that isn't there yet
    if X == 'a':
        for t, s in [(6, 'F3 .5,Bb3 1.4'), (14, 'A3 .5,C4 1.4'), (22, 'A3 .5,D4 1.4'), (30, 'G3 .5,C4 .5,E4 .9'), (38, 'Bb3 .5,D4 1.4'), (46, 'Bb3 .5,Db4 1.4'), (54, 'C4 .5,E4 1.4')]: U(s, t, .5 + .006 * t)
        U('C4 .5,C4 .5,D4 1,Bb3 1,Eb4 1,Eb4 2,F4 2,F4 1.6', 62, .85)
    else:
        U('A3 1,D4 2.5', 4.5, .66); U('Bb3 1,D4 1,G4 2.4', 11, .7); U('A3 .5,A3 .5,D4 2.6', 18.5, .76); U('Bb3 .5,Bb3 .5,D4 1,C4 1,E4 3.4', 26, .85); U('Bb3 1.5,Bb3 .5,D4 1,F4 1,F4 1.5,F4 .5,G4 1.8', 64, .92)
def theme(X, S, b):
    F = FORM[X]; th, oc, ch, me = b['th'], b['oct'], b['choir'], b['metal']; H = lambda n, t, d, sh=0, **k: line(th, 'horn', n, t, d, sh, **{**dict(players=5, gain=1.15, pan=-.25, width=.5, rel=.2, legato=.14), **k})
    V = lambda n, t, d, sh=12, **k: line(oc, 'violins', n, t, d, sh, **{**dict(players=4, gain=.95, pan=-.4, width=.5, att=.09, rel=.28, legato=.22), **k})
    def aah(bar, bars, d0, d1, gain=1.):
        for j, p in enumerate(F_[F[bar]][1][1:]): ch.gm(52, p, bar * 4, bars * 4 - .2, [(0, d0), (.7, d1), (1, d1 - .1)], gain=.6 * gain, pan=(-.55, .4, -.15, .2)[j % 4], voices=3, att=.14, rel=.4)
    for t, v in ((0, .75), (32, .9), (64, .7)): me.hit('crash', t, v, .5, pan=.3)
    if X == 'a':   # broad: every note twice as long, first horns and cellos, from bar 9 everyone
        d = lambda u: .66 + .26 * u; H(BIG, 0, d); V(BIG[:8], 0, .55, 0, gain=.6, pan=.2); line(oc, 'cello', BIG, 0, lambda u: .6 + .2 * u, players=3, gain=.6, pan=.35, att=.1, rel=.3, legato=.2)
        V(BIG[14:], 32, lambda u: .74 + .2 * u, gain=1.1); H(BIG[14:], 32, lambda u: .72 + .2 * u, 12, players=2, gain=.4, pan=-.05); line(th, 'trombone', BIG[14:], 32, lambda u: .66 + .22 * u, players=2, gain=.6, pan=.4, rel=.2)
        q = tune('G4 3,F4 1,G4 2,A4 1.8'); H(q, 64, .92); V(q, 64, .9)
        for bar in range(0, 16, 2): aah(bar if bar else 1, 2 if bar else 1, .4 + .03 * bar, .56 + .025 * bar, .9)
        aah(16, 1, .85, .92); aah(17, 1, .85, .98)
    else:
        # the head of the Oath tries twice in the dark and is cut off
        H(tune('D3 1.5,G3 .5,F3 1,Bb3 1,A3 3.5'), 0, .74); H(tune('G3 1.5,C4 .5,Bb3 1,Eb4 1,D4 3.5'), 8, .8); V(tune('G3 1.5,C4 .5,Bb3 1,Eb4 1,D4 3.5'), 8, .66); H(tune('A3 1.5,D4 .5,C4 1,F4 1,Eb4 3,D4 1,F4 3,D4 1,E4 3.6'), 16, lambda u: .78 + .16 * u); V(tune('A3 1.5,D4 .5,C4 1,F4 1,Eb4 3,D4 1,F4 3,D4 1,E4 3.6'), 16, lambda u: .7 + .2 * u)
        H(OF, 32, .92); V(OF, 32, .88, gain=1.1); H(OF, 32, .82, 12, players=3, gain=.5, pan=-.05); line(th, 'trombone', OF, 32, .85, players=2, gain=.65, pan=.4, rel=.15)
        line(oc, 'trombone', tr(OF[:4], 0), 34, .8, 12, players=2, gain=.5, pan=.55, rel=.15); line(oc, 'cello', tune('F3 4,A3 4,D4 4,C4 4,D4 4,Db4 4,G3 2,C4 2,A3 4'), 32, .7, players=3, gain=.6, pan=.35, att=.1, rel=.3, legato=.2)
        q = tune('F4 1.5,F4 .5,G4 1,Bb4 1,A4 1.5,A4 .5,C5 1.8'); H(q, 64, .95, -12); V(q, 64, .95, 0); H(q, 64, .9, players=3, gain=.8)
        for bar in range(0, 8, 2): aah(bar, 1, .5 + .04 * bar, .64 + .03 * bar, .85); aah(bar + 1, 1, .5 + .04 * bar, .66 + .03 * bar, .85)
        for bar in range(8, 18): aah(bar, 1, .7, .84 + .01 * (bar - 8), 1.05)
    me.hit('rev', 28.4, .7, .3); me.hit('rev', 60.4, .7, .25); me.hit('rev', 68.4, .9, .45)
def drums(X, S, b):
    big, mid, sb, tim, sna, fx = (b[k] for k in ('big', 'mid', 'sub', 'tim', 'sna', 'fx')); F = FORM[X]; r = S.rng
    def bigs(bar, pt, lift, g=1.1):
        pat(big, bar, pt, g, lift, -4, 4, .5, 1.1)
        for i, c in enumerate(pt):
            if c == 'X': sb.audio(boom(76, 44, .8), bar * 4 + i / 4, .75 * lift); big.hit('bigdrum', bar * 4 + i / 4, .85, .7, p=-2)
    for bar in range(18):
        h = heat(X, bar); odd = bar % 2; end = bar % 4 == 3; root = F_[F[bar]][0]; tp = next(p for p in (root % 12 + 36, root % 12 + 48) if p >= 40); lift = .8 + .2 * h
        if X == 'a' and bar < 4:   # the call goes out: skins and rims only
            bigs(bar, ('X.........o.....', 'x.....o...x.o...')[odd], .82); pat(mid, bar, ('g..g..g.g..g..o.', 'g..g..o.g..g.ooo')[odd], .55, .8, 0, 1, .8)
        elif bar >= 16: bigs(bar, ('X..x..X.X..x..X.', 'X..x..X.xoxoxxXX')[odd], .95); pat(mid, bar, ('oxoxoxoxoxoxoxox', 'xoxxxoxxxxxxXXXX')[odd], .6, .82 + .12 * odd, 1, 2, 1.1)
        elif X == 'b' and bar < 8 : bigs(bar, ('X..x..x.X..x..x.', 'X..x..x.x.xxX.xx')[1 if end else 0], lift, 1.05); pat(mid, bar, ('g.oxg.oxgoxogoxo', 'goxogoxogoxoxxoX')[odd], .55, .85, 0, 2, 1.1)
        else: bigs(bar, ('X..x..X...x.x...', 'X..x..X.x.x.X.xx')[1 if odd else 0], lift); pat(mid, bar, ('gogxgogxgoxogoxg', 'gogxgogxgoxoxoxX')[1 if end else 0], .55, .8 + .15 * h, 0, 2, 1.1)
        if bar >= 4 or X == 'b':   # snare corps: the backbeat, filled in more and more
            sna.pat('snare', bar, ('....X..g....X.gg', '..g.X..g.gg.X.xx') [odd] if h < .75 else ('gg.gX.ggg.ggX.gg', 'g.ggX.gggxggXgXx')[odd], .4, .72 + .2 * h, players=2, width=.3, pan=.1)
            pat(mid, bar, 'ogooxgoooogoxgoo', .3, .7 + .12 * h, 5, 1, .1, .6)
        tim.hit('timp', bar * 4, .7 + .2 * h, .75, p=tp, pan=-.2)
        if odd: tim.hit('timp', bar * 4 + 3, .62 + .2 * h, .65, p=tp, pan=-.2); tim.hit('timp', bar * 4 + 3.5, .7 + .2 * h, .65, p=tp, pan=-.2)
    tim.roll('timp', 64, 7.8, .4, .98, .5, 8, p=48, pan=-.2); sna.roll('snare', 68, 3.8, .45, .95, .34, 8, pan=.1); sna.roll('snare', 30, 1.9, .35, .8, .3, 8, pan=.1)
    y = riser(72 * S.spb / 72 * 8, 110, 440, r); fx.audio(y, 64, .4); fx.hit('rev', 60, .7, .3)
TARGET = dict(pulse=-24.5, strings=-22.5, brass=-23., theme=-18.8, drums=-20.)
LEVELS = dict(call=dict(pulse=1., strings=.62, brass=.3, drums=.42), hold=dict(pulse=.9, strings=.95, brass=.85, drums=.85), last=dict(pulse=.75, strings=.72, brass=.78, theme=1., drums=.95))
def build(X):
    S = Score(144, 4, 18, seed=dict(a=51, b=52)[X]); b = setup(S)
    for f in (pulse, strings, brass, theme, drums): f(X, S, b)
    S.ride = dict(a=[(0, 1.8), (2, 1.8), (4, .3), (6, 0), (15.5, 0), (16.5, -2.2), (17, -2.6)], b=[(0, .8), (3, .3), (6, 0), (15.5, 0), (16.5, -2), (17, -2.2)])[X]; return S
def make(_): master('sounds/music/extract', {x: build(x) for x in 'ab'}, TARGET, LEVELS, 'last', mono=('pulse',), ease=.7)
