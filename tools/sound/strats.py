# Builds every stratagem, vehicle and objective sound (sounds/sr_*.ogg) from CC0 recordings: python3 -I tools/sound/strats.py <dir with freesound downloads, <id>.ogg> <repo>/sounds [group,...]
# Ids, authors and pages: assets/credits/sounds-strats.md. The tools (cut, layer, bend, fin...) come from foes.py beside it, which explains them: every take ends at the same
# loudness (loudest 120 ms = -14 dBFS), so the volumes in js/01f-strats.js compare directly. Blast layers have no thump of their own: Yair's blastA / blastHeavy bring it.
import os
_h = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'foes.py')).read(); exec(_h[:_h.index("\nG = {")])
T = lambda x, sec, rel=.3: env(x[:int(sec * SR)], .001, rel) # shorten
def seg(k, a, d): return load(k)[int(a * SR):int((a + d) * SR)]
def key(i, r=1): return cut('509171', [.03, .95, 1.64, 2.18, 3.64, 4.44, 5.5, 7.26][i % 8], .12, r, rel=.05)
def scrap(i, r=1, d=1): return cut('587443', [0, 3.3, 5.25, 10.8, 12.1, 15.25, 7.95, 2.45][i % 8], d, r, rel=.4)
def rocks(i, r=1, d=1): k, a = [('179341', .43), ('567249', 0), ('179341', 11.32), ('567249', 1.13), ('336023', .85), ('179341', 2.33), ('567249', 2.7), ('336023', 3.6)][i % 8]; return cut(k, a, d, r, rel=.45)
def dirt(i, r=1, d=.9): k, a = [('210867', .78), ('353907', .18), ('210867', 1.28), ('353907', 6.9), ('260130', 8.4), ('260130', 11.1)][i % 6]; return cut(k, a, d, r, rel=.4)
def ice(i, r=1, d=.8): return cut('329744', [4.95, 5.68, 6.2, 6.68, 8.42, 4.03][i % 6], d, r, rel=.35)
snow = lambda r=1: whole('167081', r)
sub = lambda i: [lambda: lp(cut('856174', .9, 1.2, 1.1, .8, at=.01, rel=.8), 160), lambda: lp(cut('470084', 0, 1.2, .7, rel=.6), 170), lambda: lp(thud(1, .62), 170)][i % 3]()
def rain(parts, n, sec, seed, up=.12): # n bits coming down: dense at first, then thinning out
    r = np.random.default_rng(seed); o = np.zeros(int((sec + .5) * SR))
    for i in range(n):
        x = env(bend(parts[int(r.integers(len(parts)))], r.uniform(.8, 1.35)), .002, .1); t = up + (sec - up) * r.random() ** 1.7; k = int(t * SR); o[k:k + len(x)] += x[:len(o) - k] * r.uniform(.2, 1) * (1 - .6 * t / sec)
    return env(o, .01, .5)
def bang(i): # a big gun, close: how it cracks
    k, a, d = [('621002', 0, 1.3), ('187767', .13, 1.6), ('621003', 0, 1.3), ('448002', .13, 1.5), ('161341', .1, 1.2), ('187767', 6.33, 1.3)][i % 6]; return cut(k, a, d, rel=.7)
def orbit(i): return cut('209769', [.28, 3.73, 4.78, 7.78][i % 4], [2.4, 1, 2.4, 2.6][i % 4], [1, .9, 1.12, .85][i % 4], rel=1)
shell = lambda i, d=.85: env(swell(layer((cut(['241837', '241838', '241840'][i % 3], [.15, .3, .12][i % 3], d * r1, r1 * 1.12, r1 * .85, at=.05, rel=.02), 1, 0), (bp(cut('486026', 5 + i * .6, d, 1.25, .62, at=.2, rel=.02), 900, 6000), .32 + .05 * i, 0)), 1.25), .05, .015) if (r1 := [1.05, 1.2, .95, 1.35][i % 4]) else 0 # an incoming shell, ending at the hit
mt = lambda i, r=1: cut('529239', 0, 1.1, r, rel=.6) if i % 3 == 0 else cut('162263', [0, 2.78, 13.13][i % 3], .9, r, rel=.5)
fifty = lambda i, r=1, d=.5: cut(*[('668071', 0, d), ('212601', 0, d), ('212607', 0, d), ('668071', .0, d)][i % 4], r, rel=.3)
pres = lambda i, d=1: env(seg(*[('494044', .2, .8), ('367125', 0, 2), ('575261', 4, 3), ('457294', 0, 2)][i % 4]), .01, .3)[:int(d * SR)]
hyd = lambda i, r=1: cut('212941', [.28, 1.08, 3.08, 6.93, 7.73][i % 5], .7, r, rel=.25)
latch = lambda i, r=1: [lambda: cut('386698', .48, .28, r, rel=.12), lambda: whole('481789', r), lambda: cut('397595', 10.43, .3, r, rel=.12), lambda: cut('397595', 6.63, .3, r, rel=.12)][i % 4]()
spark = lambda i, d=.5, r=1: cut('499690', [3, 8, 19, 24, 34, 41][i % 6], d, r, rel=.15)
G = {
 # ---- what a blast throws about (layered over Yair's two blasts)
 'deb_dirt': lambda: [rain([dirt(j, 1.1, .5) for j in range(6)] + [rocks(j, 1.2, .3) for j in (0, 5)], 34, 1.35, i, .16) for i in range(4)],
 'deb_rock': lambda: [rain([rocks(j, 1, .5) for j in range(8)], 26, 1.4, 10 + i, .14) for i in range(4)],
 'deb_snow': lambda: [layer((hp(rain([snow(1.1), snow(.8), ice(1, 1.1, .4), ice(3, 1.2, .3)], 22, 1.3, 20 + i, .12), 200), 1, 0), (rain([ice(j, 1.15, .3) for j in range(6)], 16, 1.4, 30 + i, .2), .6, 0)) for i in range(4)],
 'deb_metal': lambda: [T(layer((scrap(i, 1.05, 1.1), 1, .08), (scrap(i + 4, .85, 1), .7, .3)), 1.5) for i in range(4)],
 'sub': lambda: [sub(i) for i in range(3)],
 'crack': lambda: [hp(env(bang(i)[:int(.4 * SR)], .001, .25), 500) for i in range(5)],
 'tail': lambda: [hp(fall(cut('367702', a, 2.4, r, at=.06, rel=1.4), 1.3), 60) for a, r in ((3.7, 1.25), (4.1, 1.1), (.98, 1.3))] + [hp(cut('486022', 4.95, 2.3, 1, at=.03, rel=1.3), 80)],
 'far': lambda: [layer((orbit(i), 1, 0), (lp(cut('367702', [7, 9.5, 12, 15][i], 1.9, .9, at=.3, rel=1.2), 500), .5, .15)) for i in range(4)],
 'nuke': lambda: [layer((hp(cut('347853', 1.3, 2.4, .9, rel=1.5), 40), 1.1, 0), (whole('blastHeavy_0', .62), 1.2, 0), (sub(0), 1.1, .02), (cut('367702', 3.65, 6.5, .72, at=.4, rel=4), .85, .5), (cut('151447', 33, 6, .8, at=1, rel=3.5), .6, 1.4), (rain([rocks(j, .8, .5) for j in range(8)], 40, 3, 5, .6), .35, .3))],
 'suck': lambda: [env(swell(bend(seg('587173', .5, 1.6)[::-1], 1.1, .8), 1.6), .1, .03), env(swell(lp(bend(seg('275990', 10, 1.6), .7, 1.1), 2500), 1.6), .1, .03)],
 # ---- arriving from above
 'shell': lambda: [shell(i) for i in range(4)],
 'bomb': lambda: [env(swell(layer((bp(cut('486026', 1.5, 1.2, 1.1, .5, at=.1, rel=.02), 500, 5000), 1, 0), (cut('241837', .1, 1.1, .85, .7, at=.1, rel=.02), .8, 0)), 1), .06, .02)],
 'shipgun': lambda: [T(layer((lp(bang(i), 900), 1, 0), (orbit(i), 1, .02)), 1.7, .9) for i in range(4)],
 'orbcrack': lambda: [layer((hp(cut('347853', a, .8, r, rel=.6), 250), 1, 0), (hp(bang(i)[:int(.5 * SR)], 300), .8, 0)) for i, (a, r) in enumerate(((1.33, 1.3), (2.12, 1.25), (2.73, 1.4)))],
 'jetin': lambda: [env(swell(cut('275990', a, 1.5, .8, 1.02, at=.3, rel=.03), 1.8), .2, .03) for a in (11.6, 12.4)],
 'jet': lambda: [layer((cut('275990', a, 2.7 * r, r * 1.2, r * .66, at=.12, rel=2), 1, 0), (cut('420560', b, 2.8, 1.25, .75, at=.15, rel=1.8), .5, .1)) for a, r, b in ((14.2, 1, .2), (15.1, .92, 9), (16.4, 1.1, 5))],
 'gunrun': lambda: [layer((cut('424917', 2 + i * .7, .75, .82 - i * .04, rel=.12), 1, 0), (cut('183656', [4.9, 13.4, 26.6][i], .75, .9, rel=.15), .9, 0), (hp(orbit(i)[:int(1.4 * SR)], 120), .35, .5)) for i in range(3)],
 'bomblets': lambda: [layer(*[(cut('807384', [34.32, 49.82, 66.59, 85.92, 90.5, 95.1][(i + j) % 6], .09, .8 + .07 * j, rel=.03), 1 - j * .07, .04 + j * .055 + .02 * ((i * j) % 3)) for j in range(9)], (hp(pres(1, .6), 900), .5, 0)) for i in range(2)],
 'napalm': lambda: [layer((cut('244926', a, 1.6, r, r * .85, at=.03, rel=.8), 1, 0), (lp(cut('241840', .1, 1.2, .7, rel=.5), 700), .6, 0)) for a, r in ((.08, 1), (.6, .8), (1.3, 1.15))],
 'sizzle': lambda: [fall(hp(cut(k, a, 1.7, r, at=.1, rel=.8), 400), 1) for k, a, r in (('468911', 3, 1), ('468911', 11, .8), ('353124', 5, 1), ('239639', 6, .85))],
 'gas': lambda: [layer((env(seg(k, a, d), .005, .8), 1, 0), (cut('94127', .03, .4, 1.3), .5, 0), (cut('457294', 0, 1, .8, at=.05, rel=.5), .5, .1)) for k, a, d in (('367125', 0, 1.9), ('575261', 3, 1.8), ('575261', 14, 1.8))],
 'stun': lambda: [layer((spark(i, .7, .85), 1, 0), (hp(cut('347853', [1.33, 2.12, 2.73][i], .5, 1.6, rel=.4), 400), .9, 0), (lp(sub(i), 200), .8, 0), (fall(cut('362975', 4 + i * 6, 1.2, 1.1, .5, rel=.6), .5), .7, .1)) for i in range(3)],
 'lance': lambda: [layer((hp(cut('347853', [1.33, 2.12][i], 1.8, 1.05, rel=1.2), 80), 1, 0), (spark(i + 2, .35, .8), .7, 0), (sub(i), 1, .03), (fall(cut('145506', 30, 1.2, 1.4, .5, rel=.6), .4), .5, 0)) for i in range(2)],
 'laserup': lambda: [layer((swell(cut('145506', 20, 1.1, .8, 1.5, at=.2, rel=.1), 1.2), 1, 0), (sub(0), .7, .85), (spark(1, .6, .8), .6, .95))],
 'arczap': lambda: [layer((zap(i + 1, .4), 1, 0), (spark(i, .35, 1.1), .9, 0)) for i in range(5)],
 'thunk': lambda: [layer((drop(i, .9, .3), 1, 0), (dirt(i, 1.2, .3), .8, 0)) for i in range(4)], # a beacon digging in
 # ---- pods, crates, hatches
 'podfall': lambda: [layer((cut('241838', .15, 1, .82, .72, at=.15, rel=.03), .8, 0), (swell(cut('728263', 1 + i * 3, 1, .85, 1.1, at=.1, rel=.05), .7), 1, 0)) for i in range(2)],
 'podland': lambda: [layer((cut('94127', .03, .6, .5, rel=.4), .7, 0), (scrap(i, .75, .7), .8, .01), (thud(i, 1), 1.2, 0), (rain([dirt(j, 1, .4) for j in range(4)], 14, .8, 50 + i, .08), .6, 0)) for i in range(3)],
 'podopen': lambda: [layer((latch(i, .85), 1, 0), (pres(i, .7), .7, .1), (hyd(i, .9), .8, .22), (drop(i, .8), .6, .55)) for i in range(3)],
 'crate': lambda: [layer((latch(i), 1, 0), (latch(i + 1, .9), .9, .16), (cut('94127', .03, .4, .9, rel=.3), .5, .3)) for i in range(3)],
 'supply': lambda: [layer((latch(i, 1.1), .8, 0), (cut('477435', [.19, 2.5, 4.62][i], .5, .8), .6, .12), (whole('reloadRifle_0', 1.1), .8, .2)) for i in range(3)],
 'vault': lambda: [layer((cut('678253', .5, 1.6, .9, rel=.2), .5, 0), (cut('468094', 0, .55, .7, rel=.3), 1, 1.3), (hyd(1, .6), .8, 1.45), (cut('172411', 18.4, 1.6, .8, at=.1, rel=.5), .7, 1.7), (cut('94127', .03, .6, .45, rel=.5), 1, 3.1))],
 # ---- turrets and the like
 'sentry': lambda: [layer((hp(fifty(i + 1, 1.12, .32), 140), 1, 0), (drop(i, 1.6, .15), .12, .09)) for i in range(5)],
 'mortar': lambda: [layer((mt(i, .95), 1, 0), (cut('94127', .03, .5, .8, rel=.4), .35, .01)) for i in range(3)],
 'rocket': lambda: [layer((env(seg(k, a, d), .002, .7), 1, 0), (bang(i)[:int(.25 * SR)], .8, 0)) for i, (k, a, d) in enumerate((('182794', .52, 1.5), ('857959', 0, 1.6), ('182794', 7.2, 1.5), ('728263', .22, 1.3)))],
 'fold': lambda: [layer((cut('401968', a, .7, r), .9, 0), (latch(i, .8), 1, .55), (hyd(i, 1.1), .6, .05)) for i, (a, r) in enumerate(((35.6, .9), (37.1, 1), (38.4, .85)))],
 'motordie': lambda: [layer((cut('476943', 2.6, 2.2, .9, .5, rel=1), 1, 0), (latch(0, .7), .8, 1.2)), layer((cut('476943', 2.6, 1.8, 1.1, .6, rel=.8), 1, 0), (drop(2, .7), .8, 1))],
 'dog': lambda: [hp(whole(f'gunMpistol_{i % 2}', r)[:int(.3 * SR)], 300) for i, r in enumerate((1.2, 1.3, 1.1, 1.25))],
 'mines': lambda: [layer((scrap(2, 1.2, .6), .5, 0), *[(drop(j, 1.2 + .06 * j, .2), .8, .1 + .09 * j) for j in range(8)])],
 'click2': lambda: [layer((click(i, .8), 1, 0), (click(i + 3, 1.1), .8, .07)) for i in range(4)],
 'shieldup': lambda: [layer((swell(cut('145506', 10, .9, .7, 1.2, at=.1, rel=.2), 1), 1, 0), (cut('512474', .15, 1.6, .9, rel=.8), .9, .1), (sub(1), .5, .6))],
 'shielddown': lambda: [layer((fall(cut('145506', 30, 1.5, 1.2, .35, rel=.6), .8), 1, 0), (cut('476943', 2.8, 1.4, 1, .5, rel=.7), .6, 0))],
 # ---- the walker
 'wstep': lambda: [layer((mfoot(i, r), .8, 0), (thud(i, 1.5), 1.1, 0), (hyd(i, 1.25), .35, .08), (cut('94127', .03, .3, .7, rel=.2), .3, .01)) for i, r in enumerate((.85, .8, .92, .78, .88))],
 'gd_dirt': lambda: [dirt(i, .95, .4) for i in range(4)], 'gd_snow': lambda: [layer((snow(r)[:int(.5 * SR)], 1, 0), (ice(i, 1, .25), .3, .03)) for i, r in enumerate((.9, 1.1, 1, 1.25))], 'gd_rock': lambda: [rocks(i, 1.1, .35) for i in (0, 1, 3, 4)],
 'wgun': lambda: [layer((T(bang(i), .55), 1, 0), (fifty(i, .75, .4), .8, 0), (drop(i, .9, .25), .16, .12)) for i in range(5)],
 'wboot': lambda: [layer((latch(0, .7), .8, 0), (hyd(1, .8), .9, .15), (cut('512474', .12, 2.2, .85, rel=.8), 1, .5), (cut('401968', 36.3, .8, .9), .6, 1.3), (hyd(4, .9), .8, 2))],
 'hatch': lambda: [layer((latch(i, .75), 1, 0), (cut('94127', .03, .4, .7, rel=.3), .7, .1)) for i in range(3)],
 'dent': lambda: [layer((whole(f'impactPlate_heavy_00{i % 2}', .7 + .06 * i), 1, 0), (scrap(i + 2, 1, .35), .6, .01)) for i in range(4)],
 # ---- the rover
 'rstart': lambda: [layer((cut('476943', .02, .5, 1.4, 1.2, rel=.05), .6, 0), (cut('419091', 1.55, 1.7, .9, rel=.6), 1, .42))],
 'rskid': lambda: [hp(cut('529225', a, .6, r, at=.05, rel=.3), 200) for a, r in ((20.3, 1.1), (28.5, 1.15), (17.3, 1.2), (19.2, 1))],
 'rbump': lambda: [layer((cut('94127', .03, .3, r, rel=.2), .6, 0), (thud(i, 2.2)[:int(.3 * SR)], .9, 0), (scrap(i, 1.4, .25), .4, .02)) for i, r in enumerate((.9, .8, 1, .85))],
 'rcrash': lambda: [layer((scrap(i, .85, 1), 1, 0), (cut('468094', 0, .5, .7, rel=.3), .9, 0), (thud(i, 1.3), .8, 0), (rain([ice(j, 1.2, .2) for j in range(4)], 8, .7, 60 + i, .06), .3, 0)) for i in range(3)],
 'rgun': lambda: [layer((hp(cut('165391', a, .1, r, rel=.05), 160), 1, 0), (hp(fifty(i + 1, 1.35, .25), 300), .7, 0)) for i, (a, r) in enumerate(((0, 1), (.0, 1.08), (.0, .94), (.0, 1.04)))],
 'overheat': lambda: [layer((env(seg('382313', a, 1.6), .01, .9), 1, 0), (cut('457294', 0, 1.2, 1.1, rel=.7), .6, 0), (click(2, .7), .5, 0)) for a in (28.1, 46.6)],
 # ---- guns that stand on the ground, and those you carry
 'hmg': lambda: [layer((fifty(i, .92, .6), 1, 0), (T(bang(i), .3), .45, 0), (drop(i, 1.3, .15), .1, .11)) for i in range(5)],
 'atgun': lambda: [layer((bang(i), 1, 0), (sub(i), .5, 0), (hyd(i, 1.2), .3, .4)) for i in (4, 1, 3)],
 'breech': lambda: [layer((latch(i, .7), 1, 0), (cut('94127', .03, .4, .8, rel=.3), .7, .2), (cut('468094', 0, .3, 1.2, rel=.2), .6, .45)) for i in range(2)],
 'mount': lambda: [layer((latch(i, .8), 1, 0), (whole('rack_0', .75), .9, .18), (drop(i, .8, .3), .5, .05)) for i in range(2)],
 'wallup': lambda: [layer((hyd(4, .8), .8, 0), (cut('172411', 18.4, .8, 1, rel=.2), .5, .05), (cut('468094', 0, .55, .7, rel=.3), 1, .55), (thud(1, 1.2), .9, .55), (scrap(3, .9, .6), .5, .58))],
 'wallhit': lambda: [layer((whole(f'impactMetal_001', .55 + .07 * i), .8, 0), (thud(i, 2.4)[:int(.3 * SR)], .9, 0), (scrap(i + 1, 1.2, .3), .4, .01)) for i in range(4)],
 'cannon': lambda: [layer((bang(i), 1, 0), (cut('94127', .03, .4, .8, rel=.3), .2, .02)) for i in (0, 2, 5, 3)],
 'charge': lambda: [layer((hp(bang(i), 120), 1, 0), (spark(i, .5, .9), .8, 0), (fall(cut('145506', 32, .9, 1.6, .6, rel=.4), .3), .5, 0)) for i in range(3)],
 'gl': lambda: [layer((cut('529239', 0, .45, 1.7, rel=.3), 1, 0), (cut('94127', .03, .25, 1.4), .3, 0)), layer((cut('162263', 2.78, .45, 1.6, rel=.3), 1, 0), (click(1, .8), .4, .03)), layer((cut('162263', 13.13, .45, 1.75, rel=.3), 1, 0), (click(2, .8), .4, .03))],
 'tubedrop': lambda: [layer((drop(i, .6, .5), 1, 0), (drop(i + 3, .65, .4), .6, .22), (drop(i + 5, .7, .3), .35, .38)) for i in range(2)],
 # ---- objectives
 'key': lambda: [layer((key(i, .9), 1, 0), (click(i, .9), .3, 0)) for i in range(8)],
 'data': lambda: [radio(cut('351257', a, d, r, rel=.05), 0, 1.5) for a, d, r in ((.36, .5, 1), (6.05, .7, 1), (2.95, .4, 1.15), (4.5, .4, 1), (3.56, .35, .85), (6.7, .6, 1.2))],
 'relay': lambda: [layer((whole('384698', .7), 1, 0), (click(i, .7), .7, .05), (cut('94127', .03, .3, .8), .4, .02)) for i in range(3)],
 'core': lambda: [layer((hyd(i, .8), .8, 0), (cut('468094', 0, .5, .6, rel=.3), 1, .4), (spark(i, .5, .8), .6, .5), (sub(1), .7, .42)) for i in range(3)],
 'corelift': lambda: [layer((latch(i, .7), 1, 0), (pres(i, .5), .6, .08), (cut('145506', 6 + 8 * i, .8, .7, .9, at=.05, rel=.4), .5, .1)) for i in range(2)],
 'genstart': lambda: [layer((whole('384698', .6), .8, 0), (cut('476943', .02, 2.5, .5, 1, at=.1, rel=.6), 1, .15), (cut('512474', .15, 2.2, .6, rel=1), .8, .8), (sub(0), .8, 1.6))],
 'online': lambda: [layer((sub(1), .8, 0), (cut('512474', .15, 2.3, .8, rel=1.2), 1, 0), (whole('384698', .6), .9, .05), (radio(cut('351257', 6.05, .8, .8), 0, 1), .35, .7))],
 'door': lambda: [layer((hyd(4, .7), 1, 0), (cut('468094', 0, .5, .7, rel=.3), .8, .05), (cut('172411', 19.25, 1.5, .8, at=.1, rel=.3), .7, .4), (cut('401968', 35.6, 1.3, .7), .5, .4), (cut('94127', .03, .6, .5, rel=.5), 1, 1.9))],
 'evac': lambda: [cut('520200', a, 1.35, .9, rel=.2) for a in (1.48, 9.78)], 'nbc': lambda: [cut('533588', 0, 6, 1.1, at=.05, rel=1.2)],
 'gasp': lambda: [hp(x, 200) for x in (cut('360469', .18, .7), cut('437667', .08, .7, 1.05), cut('207779', .12, .7, 1), cut('439258', 5.55, .7), cut('439258', 13.25, .6), cut('439258', 14.33, .6), cut('360469', .18, .7, 1.2))],
 'crowd': lambda: [hp(cut('439258', a, d, r, at=.05, rel=.5), 180) for a, d, r in ((12.8, 1.6, .95), (5.5, 1.7, 1.05))],
 'radar': lambda: [layer((fall(sum(np.sin(2 * np.pi * f * np.arange(int(1.4 * SR)) / SR) * g for f, g in ((740, 1), (1111, .25))), .35), .5, 0), (cut('401968', 27.25, .9, .7, rel=.3), .5, 0))],
 'flak': lambda: [layer((cut('581599', 0, 1.1, r, rel=.6), 1, 0), (T(bang(i), .5), .5, 0)) for i, r in enumerate((1, 1.1, .92, 1.05))],
 'flakpop': lambda: [layer((orbit(i)[:int(1.2 * SR)], .8, 0), (lp(bang(i)[:int(.6 * SR)], 1800), 1, 0)) for i in range(4)],
 'armed': lambda: [layer((latch(2, .8), 1, 0), (cut('512474', .15, 1, 1.4, rel=.4), .7, .1), (whole('384698', .7), .8, .3))],
 'sample': lambda: [layer((coin(i, 1.3, .35), 1, 0), (hp(ice(i, 1.5, .25), 1500), .5, .02)) for i in range(5)],
 'jdive': lambda: [layer((scrap(i, 1, 1), .8, .6), (cut('275990', 17 + i, 2.6, 1.1, .45, at=.05, rel=.8), 1, 0)) for i in range(1)], # a jet going down
}
LOOPS = {
 'lp_idle': lambda: level(loopof(hp(lp(seg('450135', 14, 4.6), 5000), 90, 1))), 'lp_mid': lambda: level(loopof(hp(sat(hp(seg('865228', 22, 4.6), 70), 4), 120, 1))), 'lp_high': lambda: level(loopof(seg('535040', .02, 1.65), .25)),
 'lp_gravel': lambda: level(loopof(hp(seg('251661', 1, 4.6), 220))), 'lp_snow': lambda: level(bed(4, [x[:int(.5 * SR)] for x in (snow(1.1), snow(.9), snow(1.3))] + [ice(1, 1, .3)], 3, 44)),
 'lp_servo': lambda: level(loopof(bend(seg('401968', 6.2, 3.6), .8))), 'lp_smallservo': lambda: level(loopof(hp(seg('824121', 1, 2.6), 300))),
 'lp_dog': lambda: level(loopof(hp(bend(seg('387985', 8, 6), 2.3), 350))), 'lp_beacon': lambda: level(loopof(hp(seg('362975', 6, 3), 300))),
 'lp_gen': lambda: level(loopof(lp(seg('476943', .6, 1.9), 3000), .3)), 'lp_pylon': lambda: level(loopof(seg('145506', 4, 3.6))), 'lp_gashiss': lambda: level(loopof(hp(seg('575261', 20, 3.6), 300))),
}
def write(n, x):
    p = os.path.join(OUT, f'sr_{n}.ogg')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libvorbis', '-q:a', '3.5', p], input=x.astype(np.float32).tobytes(), check=True)
    S = np.abs(np.fft.rfft(x)) ** 2; c = (S * np.fft.rfftfreq(len(x), 1 / SR)).sum() / S.sum(); on = np.nonzero(np.abs(x) > np.abs(x).max() * .1)[0][0] / SR
    global SEC; SEC += len(x) / SR; print(f'{n:12s} {len(x) / SR:5.2f}s L{20 * np.log10(rms(x)):6.1f} pk{20 * np.log10(np.abs(x).max()):5.1f} centre{c:6.0f}Hz onset{on * 1000:4.0f}ms', flush=True)
SEC = 0
for n, f in {**G, **LOOPS}.items():
    CUR = n
    if ONLY and n not in ONLY: continue
    if n in G:
        for i, x in enumerate(f()): write(f'{n}_{i}', fin(x))
    else: x = f(); x = hp(np.r_[x, x], 35)[len(x):]; x = x / np.sqrt((x * x).mean()) * .1; x = np.where(np.abs(x) > .5, np.sign(x) * (.5 + .2 * np.tanh((np.abs(x) - .5) / .2)), x); write(n, x)
print(f'{SEC:.0f} s, {SEC * 48000 * 4 / 1e6:.0f} MB decoded'); print('used', ' '.join(sorted(k for k in USED if k.isdigit())))
