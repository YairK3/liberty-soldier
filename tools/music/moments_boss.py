"""The colossi.
boss-swarm, the Diapason: 144 bpm, 18 bars = 30.0 s, D with the flat second. A worm named after an organ stop, so an organ made of breath and sine ranks carries it: clusters that slide
  a  the Drop at half speed over a 3+3+3+3+2+2 gallop      b  the maw: sinking clusters, shouts, a new line for the horns, two bars of hammering
boss-tithe, the Escheat: 84 bpm (three quarters of the front's 112), 12 bars = 34.286 s, C with Db and Gb. A foundry that walks: left foot, right foot
  a  the Demand, its answer, both raised, then the Demand at half speed      b  chain gang: chanted stabs, a lament over them, the debt called in"""
from moments import *
def pipe(p, sec, dyn, slide=0., rng=np.random, ranks=(.7, 1., .5, .42, .2, .16, .05, .08), det=.004):
    """one organ pipe, struck by air: additive ranks that beat against a second pipe, chiff at the start, a slide in semitones towards the end; dyn opens the upper ranks"""
    n = int(sec * SR); u = np.linspace(0, 1, n); f = hz(p) * 2 ** (slide * u ** 1.8 / 12); d = curve(dyn, n); o = np.zeros((n, 2))
    for c, k in ((0, 1 - det), (1, 1 + det)):
        ph = 2 * pi * np.cumsum(f * k * (1 + .0012 * np.sin(2 * pi * rng.uniform(4, 5.5) * u * sec))) / SR; ph2 = ph / 2
        for j, a in enumerate(ranks): h = (.5, 1, 1.5, 2, 3, 4, 5, 6)[j]; o[:, c] += a * np.sin(ph2 * 2 * h + j * (1 + c)) * np.clip(d * 1.5 - .09 * j, 0, 1) * (hz(p) * h < 2600)
    br = filt(rng.randn(n, 2), 'bandpass', (max(60, hz(p) * 1.5), max(300, hz(p) * 6))); o += br * (.05 + .5 * np.exp(-u * sec / .05))[:, None] * d[:, None]
    e = np.minimum(1, u * sec / .07) * np.minimum(1, (1 - u) * sec / .35); return (o * (amp(d) * e)[:, None] * .12).astype('float32')
# ================================================================ the Diapason
SFORM = {'a': ['Dm', 'Dm', 'Bb', 'Gm', 'F', 'Eb', 'Cm6', 'D5'], 'b': ['Dm', 'Eb/D', 'Dm', 'Ab', 'Gm', 'Eb', 'Ab', 'A']}
FS = {k: [c for c in v for _ in (0, 1)] + (['Eb', 'A'] if k == 'a' else ['Dm', 'Dm']) for k, v in SFORM.items()}
GAL = (0, 3, 6, 9, 12, 14)   # the gallop
def s_setup(S):
    B = desk(S)
    return dict(pipes=B('organ', .45, 1., hp=30, lp=3200, bells=((420, -2, .8),)), gmo=B('organ', .5, .7, hp=45, lp=2400), men=B('organ', .5, .8, hp=80, lp=2600), thr=B('organ', .35, .8, hp=40, lp=1600),
        syn=B('pulse', .04, 1., hp=36), heart=B('pulse', .15, 1., hp=34, lp=700),
        cel=B('drive', .16, .95, hp=75, bells=((2400, -3, .8), (220, 1.5, 1))), bas=B('drive', .12, .9, hp=45, lp=1500), trem=B('drive', .4, .75, hp=170, lp=4200), lowb=B('drive', .26, 1.05, hp=46, bells=((300, -2, .9), (1500, 1., .9))), hrn=B('drive', .36, .95, hp=95),
        th=B('theme', .36, 1., hp=80, bells=((2300, -2.5, .8),)), oct=B('theme', .38, .8, hp=190, bells=((3000, -5, .7),)), choir=B('theme', .5, .8, hp=120, lp=4000), metal=B('theme', .4, .6, hp=200, lp=7000),
        big=B('drums', .24, 1., hp=40, bells=((85, 1.5, 1.), (360, -2, .8), (2600, 2, .7))), mid=B('drums', .24, 1.1, hp=80, bells=((420, -2, .8), (3000, 2, .7))), sub=B('drums', .05, .46, hp=28, lp=150), tim=B('drums', .3, .9, hp=50), sna=B('drums', .3, .7, hp=170, lp=6000))
def organ(X, S, b):
    r = S.rng; F = FS[X]; P = lambda p, t, d, dyn, sl=0., pan=0., g=1.: b['pipes'].audio(pipe(p, d * S.spb + .3, dyn, sl, r), t, g, pan)
    for i in range(9):
        c = F[i * 2]; t = i * 8; ro = CH[c][0]; ro = ro if ro > 33 else ro + 12; ro = 38 if X == 'b' and c == 'Dm' else ro
        P(ro - 12 if ro > 36 else ro, t, 8, [(0, .85), (.3, .6), (1, .8)], 0, 0, .9); P(ro, t, 8, [(0, .8), (.4, .55), (1, .75)], 0, -.15, .75)
        if X == 'a':   # root, fifth, and the note a half step off, which swells and leans
            vo = CH[c][3]; P(vo[1], t + .5, 7.4, [(0, .4), (.7, .7), (1, .55)], 0, -.5, .5); P(vo[2], t + 1, 6.9, [(0, .35), (.7, .68), (1, .5)], 0, .5, .45)
            if i % 2: P(vo[1] + 1, t + 4, 3.8, [(0, .2), (1, .85)], -1, .2, .5)
        else:   # clusters that sink like something heavy going under
            hi = 62 + (0, 1, 0, 2, 5, 3, 6, 7, 0)[i]
            for j, q in enumerate((0, 1, 6, 7)[:3 + (i > 3)]): P(hi + q - 12 * (j == 2), t + j * .12, 7.6, [(0, .75), (.4, .5), (1, .6)], (-1, -2, -1, -3)[j] * (1 if i % 2 else .5), (-.6, .6, -.2, .3)[j], .42)
        for j, p in enumerate(CH[c][3][:3]): b['gmo'].gm(19, p - (12 if j == 0 else 0), t, 7.8, [(0, .8), (.35, .5), (1, .72)], gain=.5, pan=(0, -.4, .4)[j], voices=2, att=.03, rel=.35)
        for j, p in enumerate((ro + 12, ro + 19 if c not in ('Cm6',) else ro + 18)): b['men'].gm(52, p if p < 60 else p - 12, t + (4 if X == 'a' else 0), 3.9 if X == 'a' else 7.6, [(0, .3), (.7, .75), (1, .5)], gain=.55, pan=(-.35, .35)[j], voices=3, att=.25, rel=.5)
    for t, f, l, pn in ([(3, 36, 7, .4), (22, 41, 6, -.4), (45, 34, 8, .1), (60, 44, 5, .5)] if X == 'a' else [(1, 33, 8, 0), (17, 39, 7, -.5), (33, 31, 8, .4), (52, 36, 7, -.2)]): b['thr'].audio(throat(l, f, r, 16, .6), t, .55, pn)
def s_pulse(X, S, b):
    r = S.rng; F = FS[X]
    for bar in range(18):
        R = CH[F[bar]][0]; R = R + 12 if R < 34 else R; up = (bar % 9) / 8
        for i in range(16):
            lean = i in GAL; v = (1. if i == 0 else .84 if lean else .46) * r.uniform(.93, 1.05); p = R + (1 if i == 10 and bar % 2 else 12 if i == 14 else 0)
            b['syn'].audio(pulse_note(hz(p), .16 if lean else .09, (260 + 430 * up) * (.6 + .6 * v)), bar * 4 + i / 4, v)
        b['heart'].hit('taiko', bar * 4, .85, .5, p=-10); b['heart'].hit('taiko', bar * 4 + .75, .62, .42, p=-11)
        if bar % 2: b['heart'].hit('taiko', bar * 4 + 3, .6, .4, p=-9)
SOST = {'a': ('0e00e00800e080e0', '0e0080c80e8050e0'), 'b': ('0e00e0t000e0t0e0', '0e00e0t00te0t5e0')}   # t = the tritone
def drive(X, S, b):
    F = FS[X]; L, Hn = b['lowb'], b['hrn']; r = S.rng
    for bar in range(18):
        R, V, C, vo = CH[F[bar]]; lo = R + 12 if R < 36 else R; tn = {'0': lo, 'e': lo + 1, 't': lo + 6, '5': lo + 7, '8': lo + 12, 'c': lo + 12 + (C - R) % 12}; half = bar >= 8; arc = .1 * np.sin(pi * (bar % 4 + .5) / 4) + (.08 if half else 0)
        for i, s in enumerate(SOST[X][bar % 2]):
            hot = i in GAL; v = min(1, (.84 if hot else .48 + .05 * (i % 2 == 0)) + arc); b['cel'].spic(tn[s], bar * 4 + i / 4, v, .95, -.38, players=2 if hot else 1, ring=.19 if hot else .12)
            if half and (X == 'a' or hot): b['cel'].spic(tn[s] + 12, bar * 4 + i / 4, max(.2, v - .14), .5, .32, ring=.12)
            if hot: b['bas'].spic(lo if lo < 41 else lo - 12, bar * 4 + i / 4, min(1, v), .9, .12, ring=.26)
        lb = R if R > 32 else R + 12; d = .74 + .14 * half
        if X == 'a' and not half or X == 'b' and bar in (0, 1, 4, 5):  # a root that swells into the next change like something turning over
            if bar % 2 == 0: L.hold('tuba', lb, bar * 4, 7.6, [(0, d + .1), (.25, d - .2), (1, d + .2)], 2, .9, .1, rel=.15); L.hold('trombone', lb + (12 if lb < 40 else 0), bar * 4, 7.6, [(0, d + .1), (.25, d - .25), (1, d + .2)], 2, .8, .42, rel=.15)
            elif bar % 4 == 3: L.hold('trombone', lb + 13, bar * 4 + 2, 1.8, [(0, .4), (1, .95)], 2, .6, .5, rel=.1)
        elif bar < 16:
            for i in (GAL if bar % 4 == 3 else (0, 3, 9, 12) if bar % 2 else (0, 6, 9)):
                t = bar * 4 + i / 4; v = d + (.1 if i == 0 else 0); ln = .5 if bar % 2 or i else 1.1; L.hold('tuba', lb, t, ln, [(0, v), (1, v - .22)], 1, 1., .1, rel=.1); L.hold('trombone', lb + 12, t, ln, [(0, v), (1, v - .2)], 2, .85, .4, .2, rel=.1); L.hold('trombone', lb + (18 if X == 'b' and i == 9 else 19), t, ln, [(0, v), (1, v - .2)], 1, .6, .55, rel=.1)
    if X == 'a':   # answers in the gaps of the slow theme
        U = lambda s, t, d: line(Hn, 'horn', tune(s), t, d, players=3, gain=.8, pan=-.4, rel=.15)
        U('A3 .75,Bb3 .75,A3 1.4', 13, .7); U('F3 .75,Bb3 .75,D4 1.4', 21, .74); U('Bb3 .75,G3 .75,D4 1.4', 29, .78); U('C4 .75,A3 .75,F4 1.4', 37, .84); U('Bb3 .75,G3 .75,Eb4 1.4', 45, .86); U('C4 .75,A3 .75,Eb4 1.4', 53, .9)
        for i, (t, p) in enumerate([(64, 51), (65.5, 51), (67, 52), (68, 57), (69, 57), (70, 57), (70.75, 57), (71.5, 57)]): L.hold('trombone', p, t, .6, [(0, .9), (1, .75)], 3, .9, .4, rel=.1); L.hold('tuba', p - 12, t, .6, [(0, .9), (1, .7)], 1, .95, .1, rel=.1); Hn.hold('horn', p + 7 if i < 3 else p + 4, t, .6, [(0, .88), (1, .7)], 2, .7, -.35, rel=.1)
        for t, ps in [(8, (69, 74)), (24, (67, 74)), (40, (70, 75)), (56, (69, 74)), (64, (70, 79))]:
            for j, p in enumerate(ps): b['trem'].gm(44, p, t, 7.5, [(0, .3), (.85, .82), (1, .5)], gain=.6, pan=(-.5, .5)[j], att=.4, rel=.3)
    else:
        for i, (t, ps) in enumerate([(0, (74, 75)), (8, (75, 79)), (16, (74, 81)), (24, (75, 80)), (32, (74, 79)), (40, (75, 82)), (48, (75, 80)), (56, (76, 81)), (64, (74, 75, 80))]):
            for j, p in enumerate(ps): b['trem'].gm(44, p, t, 7.6, [(0, .75), (.4, .4), (1, .85)], gain=.6, pan=(-.55, .5, 0)[j], att=.08, rel=.2)
        for t, p, q in [(6.5, 'Bb4', 'D5'), (14.5, 'A4', 'Eb5'), (30.5, 'C5', 'Ab4'), (46.5, 'Bb4', 'Eb5')]: b['trem'].glide('violins', p, q, t, 1.4, [(0, .4), (1, .8)], .6, r.uniform(-.6, .6), .1, .3, 1.2)
        ham = [(0, 38, 0), (1.5, 38, 0), (3, 39, 0), (4, 44, 0), (5.5, 43, 0), (7, 39, 0)]
        for t, p, _ in ham:
            for w, q, g, pn in (('tuba', p, 1., .1), ('trombone', p + 12, 1., .4), ('horn', p + 24, .8, -.35)): (Hn if w == 'horn' else L).hold(w, q, 64 + t, .85, [(0, .96), (.5, .8), (1, .6)], 3 if w != 'tuba' else 2, g, pn, rel=.14)
def s_theme(X, S, b):
    F = FS[X]; th, oc, ch, me = b['th'], b['oct'], b['choir'], b['metal']; H = lambda n, t, d, sh=0, **k: line(th, 'horn', n, t, d, sh, **{**dict(players=5, gain=1.15, pan=-.25, width=.5, rel=.2), **k})
    V = lambda n, t, d, sh=12, **k: line(oc, 'violins', n, t, d, sh, **{**dict(players=4, gain=.9, pan=-.4, width=.5, att=.09, rel=.28, legato=.2), **k})
    def aah(ps, t, l, d0, d1, g=1., att=.12):
        for j, p in enumerate(ps): ch.gm(52, p, t, l, [(0, d0), (.7, d1), (1, d1 - .12)], gain=.62 * g, pan=(-.55, .4, -.15, .2)[j % 4], voices=3, att=att, rel=.35)
    for t, v in ((0, .85), (32, .95), (64, .8)): me.hit('crash', t, v, .5, pan=.3)
    if X == 'a':
        S2 = tr(DROP, 0, 2.); H(S2, 0, lambda u: .8 + .14 * u); line(th, 'trombone', S2, 0, lambda u: .78 + .16 * u, -12, players=3, gain=.8, pan=.4, rel=.18)
        V(S2[16:], 32, lambda u: .8 + .14 * u, gain=1.1); H(S2[16:], 32, .84, 12, players=2, gain=.45, pan=-.05)
        for i in range(8): aah(CH[SFORM['a'][i]][3], i * 8, 7.7, .5 + .04 * i, .64 + .04 * i)
        q = tune('G4 1.5,Bb4 1.5,G4 1,A4 1,A4 1,E4 .75,G4 .75,C#4 .4'); H(q, 64, .92); V(q, 64, .9, 0); aah(CH['Eb'][3], 64, 3.8, .85, .92); aah(CH['A'][3], 68, 3.8, .85, .98)
    else:
        q = tune('D4 3,C4 .5,Bb3 .5,A3 4,Eb4 3,D4 .5,Bb3 .5,G3 4,A3 1.5,D4 .5,C4 1,F4 1,D4 4,Eb4 3,C4 1,Ab3 4'); H(q, 0, lambda u: .8 + .1 * u); line(th, 'trombone', q, 0, .78, -12, players=2, gain=.65, pan=.4, rel=.18)
        q = tune('G3 1.5,C4 .5,Bb3 1,Eb4 1,D4 4,Bb3 1.5,Eb4 .5,D4 1,G4 1,F4 2,Eb4 2,Eb4 3,F4 1,Ab4 4,G4 3,E4 1,C#4 4'); H(q, 32, lambda u: .86 + .1 * u); V(q, 32, lambda u: .8 + .14 * u, gain=1.1); line(th, 'trombone', q, 32, .84, -12, players=2, gain=.65, pan=.4, rel=.18)
        for bar in range(16):   # the shout: short on the gallop, then one long breath
            vo = CH[F[bar]][3]
            if bar % 2 == 0:
                for i in (0, 6, 12): aah(vo, bar * 4 + i / 4, .7, .95, .85, 1., .015)
            else: aah((vo[0], vo[1], vo[2], vo[2] + 1), bar * 4, 3.7, .5, .92)
        for t, sh in ((0, 0), (1.5, 0), (3, 1), (4, 6), (5.5, 5), (7, 1)): aah((50 + sh, 57 + sh, 62 + sh, 69 + sh if sh < 5 else 57 + sh), 64 + t, .8, 1., .85, 1.05, .012)
        V(tune('D5 1.5,D5 1.5,Eb5 1,Ab4 1.5,G4 1.5,Eb4 .8'), 64, .95, 0)
    me.hit('rev', 28.4, .8, .4); me.hit('rev', 60.4, .8, .35); me.hit('rev', 68.4, .9, .45)
def s_drums(X, S, b):
    big, mid, sb, tim, sna = (b[k] for k in ('big', 'mid', 'sub', 'tim', 'sna')); F = FS[X]; r = S.rng
    for bar in range(18):
        half = bar >= 8; odd = bar % 2; end = bar % 4 == 3; root = CH[F[bar]][0]; tp = next(p for p in (root % 12 + 36, root % 12 + 48) if p >= 40)
        if bar % 2 == 0: big.hit('taiko', bar * 4, 1., 1.25, p=-9, players=5, width=.7, skin=1.); big.hit('bigdrum', bar * 4, 1., 1.1, p=-5, players=2, width=.5); sb.audio(sub(66, 31, 1.9, .34), bar * 4, 1.05); sb.audio(rumble(r, 2.6), bar * 4 + .3, .16)   # the ground
        if bar < 16:
            pt = ('X..x..x..X..x.o.', 'X..x..x..X..x.xx', 'X..x..X..x.xX.XX')[2 if end else odd]; pat(big, bar, pt, 1., .84 + .12 * half, -4, 4, .5, 1.1)
            for i, c in enumerate(pt):
                if c == 'X' and (bar % 2 or i): sb.audio(boom(74, 42, .7), bar * 4 + i / 4, .7)
            pat(mid, bar, ('goxgoogoxgooxgog', 'goxgoogoxgooxoxx')[odd], .58, .82 + .12 * half, 0, 2, 1.1)
            if half or X == 'b': pat(mid, bar, 'ogoogoogoogoogog', .34, .8, 5, 1, .1, .6); sna.pat('snare', bar, ('....X..g....X.g.', '..g.X..g.gg.X.xx')[odd], .4, .8 + .1 * half, players=2, width=.3, pan=.1)
            tim.hit('timp', bar * 4, .85, .75, p=tp, pan=-.2)
            if odd: tim.hit('timp', bar * 4 + 2.25, .7, .65, p=tp, pan=-.2); tim.hit('timp', bar * 4 + 3, .78, .65, p=tp, pan=-.2)
    if X == 'a':
        for t in (64, 65.5, 67, 68, 69, 70, 70.75, 71.5): big.hit('taiko', t, .95, 1.05, p=-4, players=4, skin=1.1); sb.audio(boom(74, 44, .6), t, .6)
        pat(mid, 16, 'oxoxoxoxoxoxoxox', .55, .85, 1, 2, 1.1); pat(mid, 17, 'xoxoxxxoxxxxXXXX', .58, .95, 1, 2, 1.1); tim.roll('timp', 68, 3.8, .5, .98, .5, 8, p=45, pan=-.2); sna.roll('snare', 68, 3.8, .4, .92, .34, 8, pan=.1)
    else:
        for t in (0, 1.5, 3, 4, 5.5, 7): big.hit('taiko', 64 + t, 1., 1.15, p=-5, players=5, skin=1.1); big.hit('bigdrum', 64 + t, 1., .9, p=-3); sb.audio(boom(76, 40, .8), 64 + t, .8); sna.hit('snare', 64 + t, .85, .4, players=2, pan=.1); tim.hit('timp', 64 + t, .9, .7, p={3: 39, 4: 44, 5.5: 43, 7: 39}.get(t, 38), pan=-.2)
        for t in (2.5, 2.75, 6.5, 6.75, 7.5, 7.75): mid.hit('taiko', 64 + t, .8, .6, p=0, players=2, skin=.8)
S_TARGET = dict(organ=-21., pulse=-25., drive=-21.8, theme=-19.6, drums=-19.8)
S_LEVELS = dict(fight=dict(organ=.8, pulse=.9, drive=.9, theme=.32, drums=.85), heavy=dict(organ=.85, pulse=.75, drive=.85, theme=1., drums=1.))
# ================================================================ the Escheat
TF = {'a': ['C', 'C', 'Ab', 'Ab', 'Db', 'Db', 'Gb', 'G', 'C', 'C', 'Gb', 'Db'], 'b': ['C', 'C', 'Db', 'C', 'Ab', 'Eb', 'Gb', 'G', 'F', 'Db', 'B', 'G']}
TC = {'C': (36, (48, 55, 60, 63)), 'Ab': (32, (48, 56, 60, 63)), 'Db': (37, (49, 56, 61, 65)), 'Gb': (42, (49, 54, 58, 66)), 'G': (43, (50, 55, 59, 68)), 'Eb': (39, (51, 55, 58, 63)), 'F': (41, (53, 56, 60, 65)), 'B': (35, (47, 54, 59, 63))}
def t_setup(S):
    B = desk(S)
    return dict(eng=B('engine', .0, 1., hp=30), grind=B('engine', .06, .9, hp=60, lp=2600), low=B('engine', .0, .9, hp=26, lp=130),
        kick=B('machine', .05, .92, hp=32, bells=((95, 2, 1.),)), plate=B('machine', .3, 2., hp=60, lp=5200, bells=((2600, -3, .8),)), foot=B('machine', .3, .72, hp=28, lp=2600), tom=B('machine', .3, .95, hp=50), sna=B('machine', .3, .7, hp=160, lp=5500),
        tick=B('gears', .12, .8, hp=300, lp=7500), cel=B('gears', .18, 1., hp=75, bells=((2400, -3, .8),)), steam=B('gears', .4, .6, hp=500, lp=6500), hum=B('gears', .4, .9, hp=60, lp=1800),
        lowb=B('brass', .28, 1.05, hp=44, bells=((300, -2, .9), (1400, 1., .9), (3000, -3, .8))), hrn=B('brass', .36, 1., hp=90, bells=((2400, -2, .8),)),
        choir=B('choir', .5, 1., hp=110, lp=3800), men=B('choir', .45, 1., hp=70, lp=2600), vio=B('choir', .4, .7, hp=190, bells=((3000, -5, .7),)), bell=B('choir', .6, .6, hp=180, lp=5000))
PRESS = {'a': ((0, 7, 10), (0, 7, 10, 14)), 'b': ((0, 3, 7, 10), (0, 3, 7, 10, 13))}
def t_kicks(X): return [bar * 4 + k / 4 for bar in range(12) for k in PRESS[X][bar % 4 == 3]]
def machine(X, S, b):
    r = S.rng; ks = t_kicks(X)
    for t in ks: v = 1. if t % 4 == 0 else .84; b['kick'].audio(T.kick(47, .32, .7), t, .95 * v); b['kick'].audio(T.rec('impactPunch_heavy_00' + str(int(t) % 2), -4, .3, 40, 2200), t, .3 * v)
    for bar in range(12):
        side = -.45 if bar % 2 else .45   # it walks: one foot a bar
        b['foot'].audio(sub(58, 27, 1.8, .36), bar * 4, .95); b['foot'].audio(T.rec('lowFrequency_explosion_001', -5, 1.6, 30, 700), bar * 4, .55, side); b['foot'].audio(T.rec('impactPlate_heavy_000', -14, 0, 40, 1800), bar * 4, .6, side); b['foot'].audio(rumble(r, 1.8), bar * 4 + .4, .12)
        if bar % 2: b['foot'].audio(T.rec('explosionCrunch_004', -7, 1.4, 30, 1400), bar * 4, .35, side)
        for k, v in ((8, 1.),) + (((15, .55),) if bar % 2 else ()) + (((4, .5), (12, .6)) if X == 'b' else ()):   # the plate falls on three
            t = bar * 4 + k / 4; i = bar % 2; b['plate'].audio(T.rec(f'hitMetal_heavy_00{i}', -9, 0, 80, 3000), t, .75 * v, .15); b['plate'].audio(T.rec(f'impactPlate_heavy_00{i}', -4, 0, 60, 2800), t, .8 * v, -.15)
            b['plate'].audio(T.fm(174, 1.414, 3.2, .3, .9), t, .2 * v, -.3 if i else .3); b['plate'].audio(filt(T.noise(.4, 5) * T.env(int(.4 * SR), .001, .12), 'bandpass', [220, 2300]), t, .36 * v)
            if v == 1.: b['tom'].hit('taiko', t, .95, .9, p=-6, players=4, skin=1.)
        b['tom'].pat('taiko', bar, {'a': ('......o..o....og', '...g..o..o..oxox'), 'b': ('..go..o..og.o.og', '..go..o..oxoxxXX')}[X][1 if bar % 4 == 3 else 0], .75, .8 + .015 * bar, p=-3, players=2, width=1.1, skin=.9)
        b['tom'].hit('timp', bar * 4, .85, .8, p={'C': 48, 'Ab': 44, 'Db': 49, 'Gb': 42, 'G': 43, 'Eb': 39, 'F': 41, 'B': 47}[TF[X][bar]], pan=-.2)
        if X == 'b' or bar >= 8: b['sna'].pat('snare', bar, ('....g...X..g..gg', '..g.g..gX..g.ggx')[bar % 2], .5, .8, players=2, width=.4, pan=.05)
    b['tom'].roll('timp', 44, 3.9, .35, .95, .55, 8, p=43, pan=-.2); b['sna'].roll('snare', 46, 1.95, .35, .85, .4, 8)
    for t0 in ((32,) if X == 'a' else (16, 32)): y = T.swell('hitMetal_heavy_001', -6, 2.1, hp=150, lp=4200); b['plate'].audio(y, t0 - len(y) / SR / S.spb, .4)
def engine(X, S, b):
    ks = {round(t * 4) for t in t_kicks(X)}
    for bar in range(12):
        R = TC[TF[X][bar]][0]; R = R - 12 if R > 39 else R; lift = bar / 11; n = int(4 * S.spb * SR); t = np.arange(n) / SR
        b['low'].audio((np.sin(2 * pi * hz(R) * t) * .5 * np.minimum(1, t / .01) * np.minimum(1, (t[-1] - t) / .03)).astype('float32'), bar * 4, .55)
        fig = {0: 0, 2: 0, 3: 0, 5: 0, 7: 1, 8: 0, 10: 0, 12: 6, 14: 0, 15: 1} if X == 'a' else {i: (0, 0, 12, 0, 0, 12, 0, 1, 0, 0, 12, 0, 6, 0, 13, 1)[i] for i in range(16)}
        for k, iv in fig.items():
            ac = bar * 16 + k in ks; ln = 1.8 if X == 'a' and ac else .95; b['eng'].audio(T.tone(round(hz(R + iv), 3), round(ln * S.spb / 4, 3), 170 + 260 * lift + (120 if ac else 0), 2.6 if ac else 1.2, .09), bar * 4 + k / 4, .62 if ac else .42)
        if bar % 2 == 0:  # a flywheel under load: pitch sags on the heavy half
            m = int(8 * S.spb * SR); u = np.arange(m) / SR; f = hz(R + 12) * (1 - .035 * np.maximum(0, np.sin(2 * pi * u / (4 * S.spb))) ** 3); ph = np.cumsum(f) / SR; y = np.tanh(3 * np.sin(2 * pi * ph + 1.6 * np.sin(2 * pi * ph * .5))) * (.6 + .4 * np.sin(2 * pi * np.cumsum(f / 8) / SR)); y = filt(y[:, None], 'bandpass', (90, 900))[:, 0] * np.minimum(1, u / .1) * np.minimum(1, (u[-1] - u) / .1); b['grind'].audio(y * .1, bar * 4, 1.)
def gears(X, S, b):
    r = S.rng
    for bar in range(12):
        R = TC[TF[X][bar]][0]; lo = R if R >= 36 else R + 12; h = bar / 11
        for i in range(16):
            g = bar * 16 + i; acc = g % 32 % 7 == 0 and g % 32 < 29; v = (.95 if acc else .55 if i % 2 == 0 else .38) * (.7 + .3 * h)   # the ledger: every seventh sixteenth
            b['tick'].audio(filt(T.noise(.3, 11 + g % 5) * T.env(int(.3 * SR), .0008, .035 if acc else .016), 'highpass', 5200), bar * 4 + i / 4, .14 * v, .4 if i % 2 else -.4); b['tick'].hit('wood', bar * 4 + i / 4, v, .4 if acc else .2, pan=-.3 if i % 4 < 2 else .3, human=.001)
            if acc: b['tick'].audio(T.rec(f'hitMetal_light_00{g % 3}', 2, .15, 1800, 6000), bar * 4 + i / 4, .16, .5 if g % 2 else -.5)
            if acc and bar % 4 == 3: b['tick'].hit('wood', bar * 4 + i / 4 + .125, v * .8, .25, human=.001)
        for i, iv in ((0, 0), (2, 0), (3, 1), (5, 0), (6, 7), (8, 0), (10, 0), (11, 1), (13, 0), (14, 6), (15, 0)) if X == 'b' or bar >= 4 else ((0, 0), (3, 1), (7, 0), (10, 0), (14, 6)):
            hot = i in (0, 7, 8, 10); b['cel'].spic(lo + 12 + iv, bar * 4 + i / 4, (.88 if hot else .6) + .1 * h, .95, -.35, players=2, ring=.18 if hot else .13); b['cel'].spic(lo + iv, bar * 4 + i / 4, (.85 if hot else .58) + .1 * h, .9, .3, ring=.2)
        if bar % 2: b['steam'].audio(T.edge(filt(r.randn(int(.7 * SR))[:, None], 'bandpass', (1200, 5000))[:, 0] * np.exp(-np.arange(int(.7 * SR)) / SR / .22), .03, .05), bar * 4 + 2.5, .05, .6 if bar % 4 == 1 else -.6)
        if bar % 4 == 0: b['hum'].hold('cello', 36, bar * 4, 15.6, [(0, .4), (.5, .6), (1, .5)], 2, .6, -.2, att=.5, rel=.6); b['hum'].hold('cello', 43 if X == 'a' else 42, bar * 4 + 4, 11.6, [(0, .3), (.6, .55), (1, .4)], 2, .45, .3, att=.7, rel=.6)
def say(bus, inst, th, beat, base, d, k=1., shout=.88, **q):   # a theme from tithe.py: (step, semitones over C, steps); every note hammered, then held
    end = max(o + l for o, _, l in th)
    for o, p, l in th:
        v = d((o / end)) if callable(d) else d; v += .06 if o % 16 == 0 else 0; ln = l * k / 4 * shout; c = [(0, v), (.18, v - .12), (.8, v - .04), (1, v - .2)] if ln > 1.2 else [(0, v), (1, v - .14)]
        bus.hold(inst, base + p, beat + o * k / 4, ln, [(a, float(np.clip(x, .1, 1))) for a, x in c], **{**dict(rel=.16, att=.02), **q})
def t_brass(X, S, b):
    L, H = b['lowb'], b['hrn']
    def low(th, t, d, k=1.): say(L, 'tuba', th, t, 36, d, k, players=2, gain=.95, pan=.1); say(L, 'trombone', th, t, 48, d, k, players=3, gain=1., pan=.42, width=.3)
    def high(th, t, d, k=1., g=.9): say(H, 'horn', th, t, 60, d, k, players=4, gain=g, pan=-.3, width=.4, att=.035)
    def stab(bar, steps, d, ln=.4):
        R, vo = TC[TF[X][bar]]
        for i in steps:
            t = bar * 4 + i / 4; L.hold('tuba', R if R > 34 else R + 12, t, ln, [(0, d), (1, d - .2)], 1, 1., .1, rel=.1); L.hold('trombone', vo[0], t, ln, [(0, d), (1, d - .2)], 2, .85, .4, rel=.1); L.hold('trombone', vo[1], t, ln, [(0, d - .04), (1, d - .24)], 1, .65, .55, rel=.1)
    if X == 'a':
        low(T.DEMAND, 0, .84); low(T.ANSWER, 8, .86); low(T.RAISE, 16, .88); low(T.TURN, 24, .92); high(T.RAISE, 16, .8, g=.8); high(T.TURN, 24, .88, g=.85)
        for t, p in ((6.5, 66), (14.5, 66)): H.hold('horn', p, t, 1.4, [(0, .4), (1, .92)], 3, .8, -.35, att=.06, rel=.12); H.hold('horn', p - 5, t, 1.4, [(0, .4), (1, .9)], 2, .6, -.15, att=.06, rel=.12)   # a siren in the horns
        low(T.DEMAND, 32, .95, 2.); high(T.DEMAND, 32, .92, 2.)
        for bar in (8, 9): stab(bar, (7, 10, 14), .82, .35)
        stab(10, (3, 10, 14), .86, .35); stab(11, (4, 7, 10, 12, 14), .95, .3)
    else:
        for bar in range(4): stab(bar, (0, 3, 7, 10) if bar % 2 == 0 else (0, 3, 7, 12, 14), .84 + .02 * bar, .42)
        for bar in range(4, 8): R, vo = TC[TF[X][bar]]; L.hold('tuba', R if R > 34 else R + 12, bar * 4, 3.7, [(0, .9), (.3, .6), (1, .88)], 2, .95, .1, rel=.15); L.hold('trombone', vo[0], bar * 4, 3.7, [(0, .9), (.3, .55), (1, .88)], 2, .85, .42, rel=.15); L.hold('trombone', vo[1], bar * 4, 3.7, [(0, .85), (.3, .5), (1, .85)], 1, .65, .55, rel=.15); stab(bar, (10, 14), .8, .3)
        la = tune('Eb4 3,D4 .5,C4 .5,Bb3 2.5,G3 1.5,Bb3 1.5,Db4 .5,C#4 1,Gb4 1,F4 2,D4 1.8'); line(H, 'horn', la, 16, lambda u: .76 + .18 * u, players=5, gain=1.05, pan=-.3, width=.4, rel=.2)
        fall = [(0, 8, 3), (4, 8, 2), (7, 10, 3), (10, 8, 5), (16, 13, 6), (22, 12, 2), (24, 8, 8), (32, 6, 3), (36, 6, 2), (39, 8, 3), (42, 6, 5), (48, 11, 6), (54, 8, 2), (56, 7, 7)]
        low([(o, p - 12 if p > 9 else p, l) for o, p, l in fall], 32, .94); high([(o, p, l) for o, p, l in fall], 32, .94, g=1.)
def t_choir(X, S, b):
    ch, men, V, bl = b['choir'], b['men'], b['vio'], b['bell']
    def aah(bar, bars, d0, d1, g=1., steps=None):
        for j, p in enumerate(TC[TF[X][bar]][1]):
            for st, ln in (steps or [(0, bars * 4 - .25)]): ch.gm(52, p, bar * 4 + st / 4, ln, [(0, d0), (.7, d1), (1, d1 - .1)], gain=.6 * g, pan=(-.5, .4, -.15, .2)[j], voices=3, att=.015 if steps else .14, rel=.25 if steps else .4)
    def chant(th, t, d, k=1.):
        for o, p, l in th:
            for q, g in ((48, 1.), (55 if p != 6 else 54, .5)): men.gm(52, q + p if q == 48 else q + min(p, 5), t + o * k / 4, l * k / 4 * .85, [(0, d), (.3, d - .1), (1, d - .12)], gain=.7 * g, pan=-.2 if q == 48 else .3, voices=4, width=.9, att=.02, rel=.2)
    VL = lambda n, t, d, sh=0: line(V, 'violins', n, t, d, sh, players=4, gain=.9, pan=-.35, width=.5, att=.08, rel=.25, legato=.18)
    for t, p in ((0, 'C3'), (8, 'C3'), (16, 'Db3' if X == 'a' else 'Ab2'), (24, 'Gb3'), (32, 'C3' if X == 'a' else 'F3'), (40, 'Gb3' if X == 'a' else 'B2')): bl.gm(14, M(p) + 12, t, 5, [(0, .85), (1, .5)], gain=.55, pan=.25, voices=2, att=.003, rel=1.2); bl.audio(T.fm(hz(p), 2.76, 1.6, 1.1, 3.5), t, .16, .25)
    if X == 'a':
        for bar in range(0, 8): aah(bar, 1, .5 + .04 * bar, .66 + .035 * bar)
        chant(T.DEMAND, 0, .85); chant(T.ANSWER, 8, .88)
        VL(tune('G4 4,Ab4 4,C5 4,Eb5 4,F5 4,Ab5 4,Gb5 2,Bb5 2,Ab5 2,G5 2'), 0, lambda u: .5 + .35 * u); VL([(60 + p + 12, l * 2 / 4 if i < 6 else 4) for i, (o, p, l) in enumerate([(0, 0, 4), (4, 0, 3), (7, 1, 3), (10, 0, 6), (16, 6, 6), (22, 5, 2), (24, 1, 8)])], 32, .92)
        chant(T.DEMAND, 32, .97, 2.); aah(8, 1, .8, .92); aah(9, 1, .85, .95); aah(10, 1, .88, .98); aah(11, 1, .85, 1.)
    else:
        for bar in range(4): aah(bar, 1, .98, .88, 1., [(0, .55), (3, .7), (7, .55), (10, 1.2)] if bar % 2 == 0 else [(0, .55), (3, .7), (7, .9), (12, .4), (14, .4)])
        for bar in range(4, 12): aah(bar, 1, .55 + .04 * (bar - 4), .72 + .035 * (bar - 4))
        VL(tune('C5 4,Eb5 4,Db5 2,F5 2,Bb5 2,B5 1.8'), 16, lambda u: .6 + .3 * u); VL(tune('Ab5 1,Ab5 .75,Bb5 .75,Ab5 1.5,Ab5 1.5,F5 .5,Db5 2,Gb5 1,Gb5 .75,Ab5 .75,Gb5 1.5,B5 1.5,Ab5 .5,G5 1.8'), 32, .94)
T_TARGET = dict(engine=-22.5, machine=-20., gears=-25.5, brass=-20.6, choir=-22.8)
T_LEVELS = dict(fight=dict(engine=1., machine=.88, gears=1., brass=.7, choir=.22), heavy=dict(engine=.9, machine=1., gears=.85, brass=1., choir=1.))
def build_s(X):
    S = Score(144, 4, 18, seed=dict(a=61, b=62)[X]); b = s_setup(S)
    for f in (organ, s_pulse, drive, s_theme, s_drums): f(X, S, b)
    S.dips = dict(organ=dip(S, [i * 8 for i in range(9)], .35, .3)); return S
def build_t(X):
    S = Score(84, 4, 12, seed=dict(a=71, b=72)[X]); b = t_setup(S)
    for f in (machine, engine, gears, t_brass, t_choir): f(X, S, b)
    k = t_kicks(X); S.dips = dict(engine=dip(S, k, .75, .1), brass=dip(S, k, .18, .1), choir=dip(S, k, .25, .14)); return S
def make(w):
    if w == 'boss-swarm': master('sounds/music/boss-swarm', {x: build_s(x) for x in 'ab'}, S_TARGET, S_LEVELS, 'heavy', mono=('pulse',), ease=.8)
    else: master('sounds/music/boss-tithe', {x: build_t(x) for x in 'ab'}, T_TARGET, T_LEVELS, 'heavy', mono=('engine',), ease=.8)
