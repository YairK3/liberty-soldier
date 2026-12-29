#!/usr/bin/env python3
"""What lies far below the edge of the map in the 2.5D view (js/07w-edge25.js): one seamless tilted landscape per planet.
   python3 tools/bake/edge25.py [ash|frost|hive] [n=2048] [out=assets/painted/t25]  ->  edge-<planet>.webp
   The ash one is kept at 1536 (n=1536): it is the softest, and mission 11 has no room for more.
RGB = lit ground, alpha = where there is ground (the holes are the lava sea, the dark sea or the river: the shader draws those live).
A periodic height field seen by the game's camera (55 degrees), lit with V25.SUN, textured with the planet's own ground sheets
(t25/m-*, sources in assets/credits/ground.md, frost25.md). Deterministic. About a minute a planet."""
import sys, os
import numpy as np
from PIL import Image
A = sys.argv[1:]; opt = lambda k, d: next((a[len(k) + 1:] for a in A if a.startswith(k + '=')), d)
N = int(opt('n', 2048)); OUT = opt('out', 'assets/painted/t25'); SRC = 'assets/painted/t25/'
KY, KZ = np.sin(np.radians(55)), np.cos(np.radians(55)); SUN = np.array([-0.5, 0.3, 0.81]); SUN /= np.linalg.norm(SUN)
S = N / 2048.0  # px per unit; the picture is 2048 units wide
yy, xx = np.meshgrid(np.arange(N), np.arange(N), indexing='ij'); xx = xx.astype(np.float32); yy = yy.astype(np.float32)
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def noise(cells, seed, wx=None, wy=None):  # periodic value noise with quintic ease, cells per picture; wx, wy = warp in px
    r = np.random.default_rng(seed).random((cells, cells), dtype=np.float32); x = xx if wx is None else xx + wx; y = yy if wy is None else yy + wy
    u = x * cells / N; v = y * cells / N; i = np.floor(u).astype(np.int32); j = np.floor(v).astype(np.int32); a = u - i; b = v - j; a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10)
    i0 = i % cells; i1 = (i + 1) % cells; j0 = j % cells; j1 = (j + 1) % cells
    return (r[j0, i0] * (1 - a) + r[j0, i1] * a) * (1 - b) + (r[j1, i0] * (1 - a) + r[j1, i1] * a) * b
def fbm(cells, seed, oct=5, wx=None, wy=None, g=0.5):
    s = 0; t = 0; w = 1.0
    for o in range(oct): s = s + noise(cells << o, seed + o * 17, wx, wy) * w; t += w; w *= g
    return s / t
def cell(cells, seed, jit=0.9, wx=0, wy=0):  # periodic Voronoi: nearest, second nearest distance (in cells), id
    R = np.random.default_rng(seed); px = R.random((cells, cells), dtype=np.float32) * jit; py = R.random((cells, cells), dtype=np.float32) * jit; idn = R.random((cells, cells), dtype=np.float32)
    u = (xx + wx) * cells / N; v = (yy + wy) * cells / N; i = np.floor(u).astype(np.int32); j = np.floor(v).astype(np.int32); d1 = np.full(u.shape, 9, np.float32); d2 = d1.copy(); ID = np.zeros_like(d1)
    for b in (-1, 0, 1):
        for a in (-1, 0, 1):
            ii = (i + a) % cells; jj = (j + b) % cells; d = np.hypot(i + a + px[jj, ii] - u, j + b + py[jj, ii] - v); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); ID = np.where(m, idn[jj, ii], ID); d1 = np.where(m, d, d1)
    return d1, d2, ID
def blur(f, s):  # periodic gaussian, s px
    k = np.fft.fftfreq(N) ; g = np.exp(-2 * (np.pi * k * s) ** 2); return np.fft.irfft2(np.fft.rfft2(f) * g[:, None] * g[None, :N // 2 + 1], s=(N, N)).astype(np.float32)
def tex(name, units):  # a ground sheet as linear colour, repeating every `units` (a divisor of 2048)
    im = Image.open(SRC + 'm-' + name + '.webp').convert('RGB').resize((int(units * S),) * 2, Image.LANCZOS); return (np.asarray(im, np.float32) / 255) ** 2.2
def at(T, u, v): h, w = T.shape[:2]; return T[np.floor(v * S).astype(np.int64) % h, np.floor(u * S).astype(np.int64) % w]

def render(H, shade, hmax, ao=(10, 34, 90)):
    """H in units, rows are ground lines (1 row = 1 projected px at z = 0). shade(j, x, z, N, f) -> linear albedo, emission"""
    c = KZ * S; K = int(np.ceil(hmax * c)) + 1; rows = np.zeros((N, N), np.float32); done = np.zeros((N, N), bool); J = np.arange(N)[:, None]; X = np.arange(N)[None, :]; Hc = H * c; prev = None
    for k in range(K, -1, -1):  # from the nearest, highest point of each view ray down
        d = np.roll(Hc, -k, axis=0) - k; hit = (d >= 0) & ~done
        if prev is not None: rows = np.where(hit, k + np.clip(d / np.maximum(d - prev, 1e-3), 0, 1), rows)
        else: rows = np.where(hit, k, rows)
        done |= hit; prev = d
    q = (J + rows) ; j0 = np.floor(q).astype(np.int64); f = (q - j0).astype(np.float32); s0 = lambda F: F[j0 % N, X] * (1 - f) + F[(j0 + 1) % N, X] * f
    dy = 1 / (S * KY) ; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * S / 2; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * dy)
    g = s0(gx), s0(gy); inv = 1 / np.sqrt(1 + g[0] ** 2 + g[1] ** 2); Nn = (-g[0] * inv, -g[1] * inv, inv); z = np.maximum(rows / c, 0) * 1.0
    # sun shadow: walk toward the sun over the height field
    sh = np.ones_like(H); L = np.hypot(SUN[0], SUN[1]); t = 2.0
    while t < hmax * L / SUN[2] * 1.05:
        ox = SUN[0] / L * t * S; oy = SUN[1] / L * t * S * KY; h = np.roll(H, (-int(round(oy)), -int(round(ox))), (0, 1)); sh = np.minimum(sh, 1 - np.clip((h - H - t * SUN[2] / L) / (1.5 + t * 0.06), 0, 1)); t += 1.5 + t * 0.05
    occ = 0
    for s in ao: occ = occ + np.clip((blur(H, s * S) - H) / (s * 0.9), -0.15, 1.2) / len(ao)
    F = dict(sh=blur(s0(sh), 0.6), ao=np.clip(1 - s0(occ) * 1.5, 0.12, 1.1), row=q, j=j0, X=X, s0=s0)
    alb, em = shade(q / (S * KY), xx / S, z, Nn, F); nd = np.clip(Nn[0] * SUN[0] + Nn[1] * SUN[1] + Nn[2] * SUN[2], 0, 1) * F['sh']
    col = alb * (nd[..., None] * 2.3 * np.array([1, .95, .86]) + F['ao'][..., None] * np.array([.56, .68, .92]) * (0.28 + 0.2 * np.maximum(Nn[2], 0))[..., None]) + em
    return col, z, F
def save(name, col, a):
    col = np.where(col > 0.7, 0.7 + (col - 0.7) / (1 + (col - 0.7) * 1.1), col); c = np.clip(col, 0, 1) ** (1 / 2.2); c = c * 0.55 + (c * c * (3 - 2 * c)) * 0.45
    im = Image.fromarray((np.dstack([c, np.clip(a, 0, 1)]) * 255 + 0.5).astype(np.uint8), 'RGBA'); im.save(f'{OUT}/edge-{name}.webp', quality=86, method=5, alpha_quality=90); print(name, os.path.getsize(f'{OUT}/edge-{name}.webp') >> 10, 'KB', 'ground', round(float(np.mean(a)), 2))
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]

def rockwall(T, y, x, z, Nn):  # the cliff sheet from the side
    w = np.abs(Nn[0]) / (np.abs(Nn[0]) + np.abs(Nn[1]) + 1e-4); w = sm(0.35, 0.65, w); return mix(at(T, x, -z * 1.0 + 40), at(T, y + 97, -z + 133), w)

def ash():
    wx = (fbm(6, 1) - .5) * 260 * S; wy = (fbm(6, 2) - .5) * 260 * S; big = fbm(5, 3, 4, wx, wy); d1, d2, _ = cell(26, 4, .9, (noise(40, 5) - .5) * 30 * S, (noise(40, 6) - .5) * 30 * S)
    v = big * .72 + fbm(13, 8, 3) * .28 + (fbm(24, 7, 4) - .5) * .16 + (d2 - d1 - .3) * .05; e = v - .54  # >0 = island
    rise = sm(0, .022, e) * 34 + sm(.035, .055, e + (noise(30, 9) - .5) * .02) * 46 + sm(.095, .115, e) * 40; H = rise * (0.85 + .3 * noise(12, 11)) + sm(0, .03, e) * ((fbm(64, 12, 4) - .5) * 14 + (1 - sm(0, .09, d2 - d1)) * -7)
    H = np.maximum(H, 0) + sm(-.012, .004, e) * 3
    T = {k: tex(k, 256) for k in ('grit', 'slab', 'wall', 'scree')}
    def shade(y, x, z, Nn, F):
        st = sm(.75, .5, Nn[2]); t = mix(at(T['slab'], x, y), at(T['scree'], x, y), sm(.45, .6, noise(18, 21))); t = mix(t, at(T['grit'], x, y), sm(.4, .6, noise(9, 22))); a = mix(t, rockwall(T['wall'], y, x, z, Nn) * 1.1, st) * .8
        low = np.exp(-z / 15.0) * (0.35 + 0.65 * np.clip(1.1 - Nn[2], 0, 1)); crk = (1 - sm(.0, .05, F['s0'](d2 - d1))) * sm(.52, .64, F['s0'](noise(14, 31))) * sm(20, 34, z)  # glow of the sea on the feet of the cliffs, hot cracks on top
        return a * (1 - .5 * low[..., None]), low[..., None] * np.array([.95, .2, .03]) * .85 + crk[..., None] * np.array([1.5, .36, .05])
    col, z, F = render(H, shade, 150); save('ash', col, sm(1.0, 3.2, z))

def frost():
    wx = (fbm(8, 1) - .5) * 150 * S; wy = (fbm(8, 2) - .5) * 150 * S; e1, e2, i1 = cell(9, 3, .9, wx, wy); f1, f2, i2 = cell(40, 4, .95, wx * .5 + (noise(50, 5) - .5) * 14 * S, wy * .5 + (noise(50, 6) - .5) * 14 * S); g1, g2, i3 = cell(84, 8, .95)
    dens = fbm(4, 9, 3); edge = (fbm(48, 10, 4) - .5) * .1
    berg = sm(.05, .085, e2 - e1 + edge * .6 - .02) * (i1 > .80) * (50 + 75 * i1) * (0.9 + .25 * noise(10, 12)); floe = sm(.05, .09, f2 - f1 + edge) * ((i2 * .8 + (dens - .5) * 3.4) > 1.02) * (6 + 9 * i2); brash = sm(.08, .2, g2 - g1) * ((i3 * .7 + (dens - .5) * 3.0) > .88) * 4
    H = np.maximum(np.maximum(berg, floe), brash); top = sm(3, 6, H); H = H + top * (fbm(20, 13, 5) - .5) * 9 + (berg > 30) * (fbm(12, 14, 3) - .5) * 26 - (berg > 30) * (1 - sm(.0, .05, g2 - g1 + (e2 - e1) * .3 - .02)) * 10 * sm(.5, .6, noise(9, 15))
    H = np.maximum(H, 0); T = {k: tex(k, 256) for k in ('fr-snow', 'fr-powder', 'fr-wall', 'fr-blue')}
    def shade(y, x, z, Nn, F):
        st = sm(.8, .5, Nn[2]); snow = mix(at(T['fr-snow'], x, y), at(T['fr-powder'], x, y), sm(.4, .6, noise(12, 21))) * .92; blue = at(T['fr-blue'], x, -z * 1.6 + y * .2); ice = blue * .55 + np.array([.10, .27, .36]) * .62; ice = ice * (.75 + .5 * noise(256, 23))[..., None]; band = .82 + .3 * np.sin(z * .55 + noise(20, 24) * 9)
        wet = np.exp(-z / 7.0); a = mix(snow, ice * band[..., None], st); return a * (1 - .45 * wet[..., None]), (wet * st)[..., None] * np.array([.0, .035, .05])
    col, z, F = render(H, shade, 160, (6, 20, 60)); save('frost', col, sm(.7, 2.0, z))

def hive():
    wx = (fbm(5, 1) - .5) * 300 * S; wy = (fbm(5, 2) - .5) * 300 * S; big = fbm(5, 3, 4, wx, wy) + (fbm(28, 7, 4) - .5) * .12; e = big - .575
    ter = lambda a: sm(a, a + .016, e + (noise(26, 40) - .5) * .02); H = ter(0) * 70 + ter(.032) * 62 + ter(.07) * 58; mesa = H > 20
    river = np.abs(fbm(3, 30, 4, wx * 1.3, wy * 1.3) - .5); rv = sm(.024, .012, river) * (1 - sm(-.05, -.01, e)); hills = (fbm(9, 31, 4)) * 26 * (1 - sm(-.03, .01, e)) * sm(.012, .07, river)
    c1, c2, ci = cell(120, 32, .9); o1, o2, oi = cell(64, 33, .9); dense = sm(.40, .52, fbm(8, 34, 3) + .05 - .5 * rv); dome = lambda d, r: np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1))
    tree = np.maximum(dome(c1, .62) * (7 + 6 * ci), dome(o1, .5) * (oi > .5) * (14 + 9 * oi)) * dense * (1 - rv); flat = 1 - sm(.4, 1.2, np.hypot(np.gradient(H, axis=0), np.gradient(H, axis=1))); tree = tree * np.where(mesa, flat * sm(.5, .62, noise(20, 36)) * .8, 1)
    tree = tree * (.8 + .4 * noise(400, 37)); base = H * (0.95 + .1 * noise(40, 38)) + mesa * (fbm(40, 39, 4) - .5) * 12 + hills + 3 * (1 - rv); H2 = np.maximum(base + tree - 6 * rv, 0)
    T = {k: tex(k, 256) for k in ('hv-wall', 'hv-soil', 'hv-moss', 'hv-slab')}; tk = np.clip(tree / 5, 0, 1); hue = np.where(oi > .5, oi, ci)
    def shade(y, x, z, Nn, F):
        gs = F['s0'](tk); h = F['s0'](hue); rnd = noise(512, 41); zb = F['s0'](base); ground = mix(at(T['hv-moss'], x, y) * np.array([.7, .85, .6]), at(T['hv-soil'], x, y), sm(.42, .6, noise(14, 42))); ground = mix(ground, at(T['hv-slab'], x, y) * .8, sm(30, 60, zb))
        a = mix(ground, rockwall(T['hv-wall'], y, x, z, Nn) * (.9 + .25 * np.sin(z * .28 + noise(8, 43) * 6))[..., None] * 1.15, sm(.75, .5, Nn[2]) * sm(14, 24, z) * (1 - gs)); leaf = mix(np.broadcast_to(np.array([.050, .072, .018]), a.shape), np.broadcast_to(np.array([.16, .11, .03]), a.shape), sm(.55, 1, h)); leaf = leaf * (.55 + .9 * rnd)[..., None]
        return mix(a, leaf, sm(.1, .35, gs)), np.zeros((1, 1, 3))
    col, z, F = render(H2, shade, 230); r = np.clip(F['s0'](rv.astype(np.float32)), 0, 1); save('hive', col, 1 - sm(.35, .7, r))

for n in ('ash', 'frost', 'hive'):
    if not [a for a in A if '=' not in a] or n in A: globals()[n]()
