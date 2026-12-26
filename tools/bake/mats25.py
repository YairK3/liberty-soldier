#!/usr/bin/env python3
"""UNLIT tileable materials for the 2.5D terrain shader (ash planet), from CC0 Poly Haven scans plus seeded procedural relief.

   python3 tools/bake/mats25_fetch.py                         # once: scans into /tmp/t25/src (not in the repo)
   python3 tools/bake/mats25.py [only=grit,wall,...] [src=/tmp/t25/src] [out=assets/painted/t25] [prev=/tmp/t25/mats] [q=90]

   m-<name>.webp    albedo, sRGB: no sun in it (what the scan's own light left behind is regressed out), only mild cavity darkening
   m-<name>-n.webp  RG = tangent normal xy * 0.5 + 0.5 (x right, y DOWN the image), B = relief height 0..1
   m-crust-g.webp   heat in the cracks, grey 0..1;  m-molten: albedo = the emissive colour
   mats.json        { name: { units: [x, y] } } world units per tile
   prev= writes a 2x2 albedo sheet, a relit 2x2 sheet and a 1:1 relit crop per material. Everything is seeded and deterministic."""
import json, os, sys
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image
from scipy import fft, ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ground2 import srgb2lin, lin2srgb, smooth, lum, blur, norm01, synth

ARGS = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = ARGS.get('src', '/tmp/t25/src'); OUT = ARGS.get('out', os.path.join(HERE, '../../assets/painted/t25')); PREV = ARGS.get('prev')
Q = int(ARGS.get('q', 90))
SUN = np.array([-0.55, 0.2, 0.81], np.float32); SUN /= np.linalg.norm(SUN)     # preview only: x right, y down the map (south), z up
UNITS = {'grit': 512, 'ash': 512, 'slab': 512, 'scree': 512, 'wall': 256, 'dirt': 128, 'crust': 256, 'molten': 256}
F = np.float32
def col(r, g, b): return srgb2lin(np.array([r, g, b], F) / 255)

def freqs(n): f = (np.fft.fftfreq(n) * n).astype(F); return f[None, :], f[:, None]
def white(n, seed): return fft.fft2(np.random.default_rng(seed * 1013 + 7).standard_normal((n, n), dtype=F), workers=1)
def pnoise(n, cells, seed, octaves=4, gain=0.5):
    """periodic fBm in [0, 1], filtered white noise: no lattice, so blobs never line up in rows. cells = features across the tile"""
    fx, fy = freqs(n); f = np.sqrt(fx * fx + fy * fy) + 1e-6; f0 = cells * 0.5; top = f0 * 2 ** octaves
    a = (1 + (f / f0) ** 2) ** (0.5 * (np.log2(gain) - 1)) * (f <= max(top, 2.5)) * (1 - np.exp(-(f / (0.35 * f0)) ** 4)); a[0, 0] = 0
    return norm01(fft.ifft2(white(n, seed) * a, workers=1).real, 0.5, 99.5)

# ---------------------------------------------------------------- scans
def resize(a, P):
    """wrap-padded resize, so a seamless scan stays seamless"""
    n = a.shape[0]
    if n == P: return a
    k = 32; pad = np.pad(a, ((k, k), (k, k)), mode='wrap'); q = P / n; m = int(k * q)
    im = Image.fromarray(pad).resize((P + 2 * m, P + 2 * m), Image.LANCZOS, box=(k - m / q, k - m / q, k + n + m / q, k + n + m / q))
    return np.asarray(im, F)[m:m + P, m:m + P]

def scan(name, P, nk=1.0, flat=0.6, delight=1.0):
    """a scan at P x P px: alb (linear), h (0..1), slope sx, sy (dh/dx, dh/dy: x right, y down), ao.
       flat = how much of the broad light/dark drift is divided out; delight = how much of the shading that follows the normal is removed"""
    def im(kind, mode): return np.asarray(Image.open(os.path.join(SRC, f'{name}_{kind}.jpg')).convert(mode), F) / 255
    c = im('diff', 'RGB'); alb = np.dstack([resize(c[..., i], P) for i in range(3)]); alb = srgb2lin(np.clip(alb, 0.004, 1))
    h = resize(im('disp', 'L'), P); nr = im('nor', 'RGB') * 2 - 1; ao = np.clip(resize(im('arm', 'RGB')[..., 0], P), 0, 1)
    nz = np.maximum(nr[..., 2], 0.18); sx = resize(np.clip(-nr[..., 0] / nz, -3, 3), P) * nk; sy = resize(np.clip(nr[..., 1] / nz, -3, 3), P) * nk   # OpenGL: +Y is up the image
    y = np.log(np.maximum(lum(alb), 1e-3)); lo = blur(y, P / 14); y0 = y - lo * flat
    if delight:                                                # least squares: log light ~ a sx + b sy, on what is not a crack
        w = (ao > 0.5).ravel()[::7]; A = np.stack([np.tanh(sx).ravel()[::7], np.tanh(sy).ravel()[::7], np.ones(sx.size, F).ravel()[::7]], 1)[w]
        k, *_ = np.linalg.lstsq(A, (y - lo).ravel()[::7][w], rcond=None)
        y0 = y0 - delight * (k[0] * np.tanh(sx) + k[1] * np.tanh(sy)); print(f'  {name}: light left in the scan {k[0]:+.3f} {k[1]:+.3f}', flush=True)
    alb = alb * np.exp(y0 - y)[..., None]
    return dict(alb=alb.astype(F), h=h.astype(F), sx=sx.astype(F), sy=sy.astype(F), ao=ao.astype(F))

def tile(s, n, seed, cells, **k):
    """n x n without a visible repeat (the Voronoi re-tiler of ground2)"""
    s = dict(s); s['nor'] = np.dstack([s.pop('sx'), s.pop('sy'), np.ones_like(s['h'])]); o = synth(s, n, seed, cells=cells, **k)
    nz = np.maximum(o['nor'][..., 2], 0.05); return dict(alb=o['alb'], h=o['h'], ao=o['ao'], sx=o['nor'][..., 0] / nz, sy=o['nor'][..., 1] / nz)

# ---------------------------------------------------------------- shaping
def slope(H, ppu=1.0):
    """slopes of a height field given in world units, ppu = px per unit"""
    return ndi.sobel(H, 1, mode='wrap') / 8 * ppu, ndi.sobel(H, 0, mode='wrap') / 8 * ppu

def grade(alb, target, keep=0.4, contrast=1.0):
    """bring a linear albedo to a mean colour (0..255 sRGB, met in sRGB), keeping `keep` of its own hue variation"""
    t = col(*target); m = alb.reshape(-1, 3).mean(0); y = lum(alb); ly = np.maximum(y / y.mean(), 1e-3)[..., None]
    rel = np.maximum(alb / m, 1e-3); return (t * ly ** contrast * np.clip(rel / ly, 0.3, 3) ** keep).astype(F)

def fit(alb, target):
    """scale each channel until the sRGB mean is the target"""
    t = np.array(target, F) / 255
    for _ in range(6): alb = alb * (t / lin2srgb(alb).reshape(-1, 3).mean(0)) ** 2.0
    return np.clip(alb, 0, 1).astype(F)

def mix(a, b, w):
    if getattr(a, 'ndim', 0) == 3 and getattr(w, 'ndim', 0) == 2: w = w[..., None]
    return a * (1 - w) + b * w

def cavity(H, s, k): return 1 - np.clip((blur(H, s) - H) * k, 0, 1)

def highpass(h, s, keep=0.25): return h - blur(h, s) * (1 - keep)

def emit(name, alb, sx, sy, h, heat=None):
    os.makedirs(OUT, exist_ok=True); n = alb.shape[0]
    nz = 1 / np.sqrt(1 + sx * sx + sy * sy); nx = -sx * nz; ny = -sy * nz; h = norm01(h, 0.2, 99.8)
    a8 = (np.clip(lin2srgb(alb), 0, 1) * 255 + 0.5).astype(np.uint8)
    n8 = (np.clip(np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, h]), 0, 1) * 255 + 0.5).astype(np.uint8)
    def save(a, suf, q):
        p = os.path.join(OUT, f'm-{name}{suf}.webp'); Image.fromarray(a).save(p, 'WEBP', quality=q, method=6)
        print('wrote', os.path.basename(p), a.shape[1::-1], os.path.getsize(p) // 1024, 'KB', flush=True)
    save(a8, '', Q); save(n8, '-n', Q + 2)
    if heat is not None: save((np.clip(heat, 0, 1) * 255 + 0.5).astype(np.uint8), '-g', Q)
    print(f'  {name}: sRGB mean', a8.reshape(-1, 3).mean(0).round(1), 'normal z mean %.2f' % nz.mean(), flush=True)
    p = os.path.join(OUT, 'mats.json'); j = json.load(open(p)) if os.path.exists(p) else {}
    j[name] = {'units': [UNITS[name]] * 2}; j = {k: j[k] for k in UNITS if k in j}
    with open(p, 'w') as f: json.dump(j, f, indent=1); f.write('\n')
    if PREV: preview(name)

# ---------------------------------------------------------------- previews: read the files back, so what is looked at is what ships
def preview(name):
    os.makedirs(PREV, exist_ok=True); rd = lambda s: np.asarray(Image.open(os.path.join(OUT, f'm-{name}{s}.webp')), F) / 255
    a = rd(''); nn = rd('-n'); xy = nn[..., :2] * 2 - 1; z = np.sqrt(np.clip(1 - (xy ** 2).sum(2), 0, 1)); wall = name.split('-')[-1] in ('wall', 'dirt')
    # a wall facing the camera: image x = east, image y = down (-z), normal = south
    L = np.array([SUN[0], -SUN[2], SUN[1]]) if wall else SUN
    nl = np.clip(xy[..., 0] * L[0] + xy[..., 1] * L[1] + z * L[2], 0, 1); up = -xy[..., 1] if wall else z
    lit = nl[..., None] * np.array([2.5, 2.35, 2.1], F) * (0.8 if wall else 0.75) + (0.42 + 0.22 * up)[..., None] * np.array([0.62, 0.72, 0.85], F) * 1.1
    c = srgb2lin(a) * lit
    if name == 'molten': c = srgb2lin(a) * 1.3
    if name == 'crust': g = rd('-g'); g = g if g.ndim == 2 else g[..., 0]; c = c + g[..., None] ** np.array([1.0, 1.9, 4.0], F) * np.array([2.2, 0.75, 0.22], F)
    c = lin2srgb(c); u8 = lambda v: Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)); n = a.shape[0]
    for suf, v in (('2x2', a), ('lit2x2', c)):
        im = u8(np.tile(v, (2, 2, 1))); im.resize((1400, 1400), Image.LANCZOS).save(os.path.join(PREV, f'{name}-{suf}.jpg'), quality=90)
    v = np.roll(c, (n // 4, n // 4), (0, 1))[:1000, :1000]; u8(v).save(os.path.join(PREV, f'{name}-lit1x.jpg'), quality=92)
    if wall:                                                   # as the game sees a 90-unit cliff: cos55 squash, 3 px per unit
        u = UNITS[name]; w = u8(np.tile(c, (2, 4, 1))); h9 = int(90 * n / u)
        im = Image.new('RGB', (1400, 520)); s = 3
        for i in range(3):
            y0 = i * h9 % n; k = w.crop((0, y0, int(1400 / s * n / u), y0 + h9)); im.paste(k.resize((1400, int(90 * s * 0.5736)), Image.LANCZOS), (0, i * 172))
        im.save(os.path.join(PREV, f'{name}-cliff.jpg'), quality=92)

# ---------------------------------------------------------------- ground
def rust(a, m, k, tint=(1.3, 0.94, 0.76)): return a * (1 + (np.array(tint, F) - 1) * (m * k)[..., None])

def bake_grit():
    n = 2048; ppu = n / 512; s = tile(scan('rock_ground', 1024, 1.15), n, 11, 6, hk=1.2); t = tile(scan('rocks_ground_09', 1024, 1.1), n, 12, 6, hk=1.2)
    for q in (s, t): q['alb'] = q['alb'] * (0.7 + 0.3 * q['ao'])[..., None]; q['alb'] /= blur(lum(q['alb']), 45)[..., None] ** 0.85   # same broad tone in both
    w = smooth(0.35, 0.65, pnoise(n, 9, 13, 4) + 0.25 * (t['h'] - s['h']))                              # finer grit and stonier grit in patches
    o = {k: mix(grade(s[k], (84, 82, 82), 0.14, 0.95) if k == 'alb' else s[k], grade(t[k], (84, 82, 82), 0.14, 0.95) if k == 'alb' else t[k], w) for k in s}
    big = 0.5 * pnoise(n, 4, 14, 4) + 0.5 * pnoise(n, 9, 19, 3); h = highpass(o['h'], 60); hn = norm01(h); a = o['alb']
    dust = smooth(0.55, 0.15, blur(hn, 2)) * smooth(0.4, 0.75, pnoise(n, 14, 15, 5)) * 0.5               # pale ash settled in the low places
    a = mix(a, col(120, 117, 115) * (0.8 + 0.4 * pnoise(n, 200, 16, 2))[..., None], dust)
    a = rust(a, smooth(0.45, 0.9, pnoise(n, 11, 17, 5)) * (0.4 + 0.6 * pnoise(n, 120, 20, 2)), 0.45)
    a = a * (0.8 + 0.4 * big)[..., None] * (0.7 + 0.3 * cavity(hn, 5, 5))[..., None]
    gx, gy = slope(big * 5 + pnoise(n, 11, 18, 3) * 2.2, ppu)
    emit('grit', fit(a, (86, 83, 82)), o['sx'] + gx, o['sy'] + gy, hn + 0.25 * big)

def bake_ash():
    n = 2048; ppu = n / 512; s = scan('aerial_beach_01', n, 1.0, flat=0.9); g = tile(scan('rocks_ground_01', 900, 1.0), n, 21, 6)
    yy, xx = np.mgrid[0:n, 0:n].astype(F); wx = (pnoise(n, 3, 27, 2) - 0.5) * 260; wy = (pnoise(n, 3, 28, 2) - 0.5) * 260
    at = lambda f: ndi.map_coordinates(f, [yy + wy, xx + wx], order=1, mode='grid-wrap')                 # the wind wavers: ripples bend with it
    fx, fy = freqs(n); r = np.sqrt(fx * fx + fy * fy) + 1e-6; band = np.exp(-((r - 46) / 9) ** 2 - (np.arctan2(fx, fy) / 0.3) ** 2) * (fy > 0)
    z = fft.ifft2(white(n, 26) * band, workers=1); env = np.abs(z); z = at(z.real / env.mean()) + 1j * at(z.imag / env.mean())   # analytic ripples: a phase with natural forks, and an envelope
    ph = np.angle(z); saw = 0.5 + 0.5 * np.sin(ph + 0.55 * np.sin(ph)); rip = norm01(saw * np.clip(np.abs(z), 0, 1.3) ** 0.6 + 0.35 * norm01(blur(at(highpass(s['h'], 30, 0.0)), 1.5))); drift = 0.6 * pnoise(n, 4, 22, 2) + 0.4 * norm01(ndi.gaussian_filter(pnoise(n, 14, 23, 3), (14, 60), mode='wrap'))
    k = 0.2 + 0.8 * smooth(0.25, 0.65, pnoise(n, 5, 24, 3)); grain = pnoise(n, 512, 25, 1); gh = norm01(highpass(g['h'], 40, 0))
    H = drift * 11 + rip * 2.0 * k + grain * 0.2; gx, gy = slope(blur(H, 0.6), ppu)
    peek = smooth(0.7, 0.76, gh + 0.35 * (0.5 - drift) + 0.15 * (0.5 - rip)) * smooth(0.42, 0.22, drift + 0.2 * (pnoise(n, 9, 29, 3) - 0.5))      # cinders the ash has not buried
    peek = smooth(0.35, 0.6, peek)
    a = grade(s['alb'], (140, 137, 134), 0.12, 0.6) * (0.8 + 0.3 * rip * k + 0.14 * grain)[..., None]     # darker, coarser grains gather in the troughs
    a = a * (0.86 + 0.28 * drift)[..., None]; a = a * (1 - 0.35 * blur(peek, 4))[..., None]; a = mix(a, grade(g['alb'], (88, 86, 86), 0.2, 0.9), peek)
    emit('ash', fit(a, (141, 138, 134)), gx * (1 - peek) + g['sx'] * peek, gy * (1 - peek) + g['sy'] * peek, 0.5 * drift + 0.4 * rip * k + 0.3 * peek * gh)

def bake_slab():
    n = 2048; s = scan('marble_cliff_06', n, 1.0, flat=0.85); fine = tile(scan('rock_ground', 1024), n, 33, 6); g = tile(scan('seaside_rock', 1024, 0.6, flat=1), n, 36, 6)
    h = norm01(highpass(s['h'], 110, 0.15)); a = grade(s['alb'], (72, 72, 75), 0.12, 0.6) * (lum(g['alb']) / lum(g['alb']).mean())[..., None] ** 0.35
    low = norm01(0.55 * h + 0.45 * s['ao']); fill = smooth(0.46, 0.28, blur(low, 2) + 0.2 * (pnoise(n, 9, 32, 4) - 0.5) - 0.06 * (norm01(fine['h']) - 0.5))
    a = mix(a, grade(fine['alb'], (92, 89, 87), 0.15, 0.9), fill * 0.9)                                   # grit and ash caught between the slabs
    a = rust(a, smooth(0.5, 0.9, pnoise(n, 9, 34, 5)), 0.5) * (0.6 + 0.4 * mix(s['ao'], fine['ao'], fill))[..., None] * (0.85 + 0.3 * pnoise(n, 6, 35, 3))[..., None]
    f = 1 - 0.6 * fill
    emit('slab', fit(a, (74, 73, 75)), s['sx'] * f + fine['sx'] * fill * 0.8 + g['sx'] * (1 - fill), s['sy'] * f + fine['sy'] * fill * 0.8 + g['sy'] * (1 - fill), h)

def bake_scree():
    n = 2048; s = tile(scan('rocks_ground_01', 1024, 1.0, flat=0.7), n, 41, 6, hk=1.6); h = norm01(highpass(s['h'], 45, 0.1))
    a = grade(s['alb'], (82, 80, 80), 0.3, 0.85); soil = smooth(0.4, 0.15, h) * 0.6; a = mix(a, a * np.array([0.72, 0.68, 0.66], F), soil)
    a = rust(a, smooth(0.42, 0.9, pnoise(n, 12, 42, 5)) * (0.35 + 0.65 * smooth(0.35, 0.65, pnoise(n, 90, 44, 2))), 0.7)          # oxidised cinders
    a = a * (0.6 + 0.4 * s['ao'])[..., None] * (0.65 + 0.35 * cavity(h, 7, 3.5))[..., None] * (0.82 + 0.36 * pnoise(n, 4, 43, 3))[..., None]
    emit('scree', fit(a, (80, 76, 74)), s['sx'], s['sy'], h)

# ---------------------------------------------------------------- faces
def columns(n, count, seed, ppu):
    """macro relief of a columnar basalt face, world units: joints wander down the face, every prism has its own depth and a
       faceted front, and breaks off at its own heights (small shelves). Periodic both ways."""
    r = np.random.default_rng(seed); yy, xx = np.mgrid[0:n, 0:n].astype(F)
    xw = (xx + (pnoise(n, 3, seed + 1, 3) - 0.5) * n * 0.05 + (pnoise(n, 12, seed + 2, 2) - 0.5) * n * 0.012) / n * count
    jit = (r.random(count) - 0.5).astype(F) * 0.55; dep = r.random((count, 7)).astype(F); ph = r.random(count).astype(F); face = (r.random((count, 7)) - 0.5).astype(F)
    i0 = np.floor(xw).astype(int); b = lambda i: i + jit[np.mod(i, count)]
    i0 = np.where(xw < b(i0), i0 - 1, i0); i0 = np.where(xw >= b(i0 + 1), i0 + 1, i0); c = np.mod(i0, count); l = b(i0); w = b(i0 + 1) - l; u = np.clip((xw - l) / w, 0, 1)
    cuts = np.sort(r.random((count, 7)), 1).astype(F); yv = np.mod(yy / n + ph[c] + (pnoise(n, 16, seed + 3, 4) - 0.5) * 0.05, 1.0); seg = np.zeros((n, n), int); dc = np.full((n, n), 9, F)
    for k in range(7): seg += yv > cuts[c, k]; dc = np.minimum(dc, np.abs(yv - cuts[c, k]))
    seg = np.mod(seg, 7)                                                                                # past the last cut = the first segment again
    prism = np.minimum(1, np.minimum(u, 1 - u) * 3.2) ** 0.8; tilt = (u - 0.5) * face[c, 0]
    H = (dep[c, 0] * 4.0 + dep[c, seg] * 2.2) + prism * 4.0 + tilt * 4.0
    joint = np.minimum(u, 1 - u) * w * n / count / ppu; H = H - 3.0 * np.exp(-joint / 0.9) - 0.7 * np.exp(-dc * n / ppu / 0.6)
    return H.astype(F), joint.astype(F)

def bake_wall():
    n = 2048; ppu = n / 256; s = scan('marble_cliff_01', n, 0.9, flat=0.75); b = scan('cliff_side', n, 0.9, flat=0.9); g = tile(scan('seaside_rock', 1024, 0.9, flat=1), n, 56, 6)
    H, joint = columns(n, 11, 51, ppu); H = blur(H, 2.0)
    yy = np.mgrid[0:n, 0:n][0].astype(F) / n; wav = (pnoise(n, 3, 52, 4) - 0.5) * 0.16; thick = 0.35 + 1.1 * pnoise(n, 5, 57, 2)      # beds of broken strata between the flows, pinching out
    band = np.zeros((n, n), F)
    for y0, hw in ((0.2, 0.034), (0.66, 0.05)): d = np.abs(np.mod(yy + wav - y0 + 0.5, 1) - 0.5) + 0.05 * (s['h'] - b['h']); band = np.maximum(band, smooth(0.008, -0.008, d - hw * thick))
    hs = highpass(s['h'], 160, 0.2); hb = highpass(b['h'], 160, 0.2); gx, gy = slope(mix(H, blur(H, 60) - 3.0, blur(band, 5)), ppu)
    sx = mix(s['sx'], b['sx'], band) + np.clip(gx, -1.6, 1.6) * 0.7 + g['sx']; sy = mix(s['sy'], b['sy'], band) + np.clip(gy, -1.6, 1.6) * 0.7 + g['sy']
    ca = grade(s['alb'], (82, 82, 84), 0.12, 0.7); cb = grade(b['alb'], (80, 76, 75), 0.12, 0.65); a = mix(ca, cb, band) * (lum(g['alb']) / lum(g['alb']).mean())[..., None] ** 0.6
    streak = norm01(ndi.gaussian_filter(pnoise(n, 48, 53, 2), (90, 3), mode='wrap')); a = rust(a, smooth(0.5, 0.9, 0.5 * streak + 0.5 * pnoise(n, 7, 54, 4)), 0.7) * (0.78 + 0.4 * streak)[..., None]
    h = norm01(H, 1, 99) * 0.5 + norm01(mix(hs, hb, band)) * 0.5; ledge = smooth(0.35, 1.0, -blur(sy, 1.5)) * (0.4 + 0.6 * pnoise(n, 30, 55, 3))
    a = mix(a, np.broadcast_to(col(132, 129, 126), a.shape), ledge * 0.5)                                   # ash lying on whatever faces up
    ao = mix(s['ao'], b['ao'], band); a = a * (0.5 + 0.5 * ao)[..., None] * (0.6 + 0.4 * cavity(h, 14, 4))[..., None] * (1 - 0.4 * np.exp(-joint / 0.8) * (1 - band))[..., None]
    emit('wall', fit(a, (84, 82, 82)), sx, sy, h)

def bake_dirt():
    n = 1024; ppu = n / 128; s = scan('rocks_ground_08', n, 1.2, flat=0.8); g = scan('rocks_ground_01', n, 0.9, flat=0.8)
    yy = np.mgrid[0:n, 0:n][0].astype(F) / n; r = np.random.default_rng(61); v = yy + (pnoise(n, 3, 62, 4) - 0.5) * 0.07
    m = 9; cut = np.sort((np.arange(m) + r.random(m) * 0.8) / m); v = np.mod(v, 1); idx = np.zeros((n, n), int); edge = np.full((n, n), 9, F)
    for c in cut: idx += v > c; d = np.mod(v - c + 0.5, 1) - 0.5; edge = np.where(np.abs(d) < np.abs(edge), d, edge)
    idx = np.mod(idx, m); tone = np.array([1.0, 0.72, 1.25, 0.85, 1.5, 0.78, 1.1, 0.68, 1.3], F)[idx]; out = r.random(m).astype(F)[idx]; stony = (r.random(m) > 0.45).astype(F)[idx]
    tone = blur(tone, 2.5); out = blur(out, 5); hg = norm01(highpass(g['h'], 40, 0)); stones = smooth(0.56, 0.68, hg + 0.12 * (pnoise(n, 6, 63, 3) - 0.5)) * blur(stony, 6)
    hs = norm01(highpass(s['h'], 70, 0.1)); H = out * 2.2 + hs * 1.2 + stones * 1.4 + pnoise(n, 8, 64, 3) * 1.6; gx, gy = slope(blur(H, 1.2), ppu)
    a = grade(s['alb'], (84, 79, 76), 0.3, 0.8) * tone[..., None]; a = mix(a, grade(g['alb'], (90, 88, 88), 0.25, 0.8), stones)
    a = a * (0.6 + 0.4 * mix(s['ao'], g['ao'], stones))[..., None] * (0.65 + 0.35 * cavity(norm01(H), 7, 4))[..., None]
    a = rust(a, smooth(0.4, 0.95, pnoise(n, 9, 65, 5)), 0.6)
    emit('dirt', fit(a, (88, 82, 78)), mix(s['sx'], g['sx'], stones) + gx * 0.8, mix(s['sy'], g['sy'], stones) + gy * 0.8, H)

# ---------------------------------------------------------------- lava
def voro(n, cells, seed, warp):
    """periodic warped Voronoi: distance to the nearest cell border (px) and a random number per cell"""
    r = np.random.default_rng(seed); cs = n / cells; yy, xx = np.mgrid[0:n, 0:n].astype(F)
    px = xx + (pnoise(n, 6, seed + 1, 4, 0.42) - 0.5) * cs * warp; py = yy + (pnoise(n, 6, seed + 2, 4, 0.42) - 0.5) * cs * warp
    J = r.random((2, cells, cells)).astype(F); R = r.random((cells, cells)).astype(F); ci = np.floor(px / cs).astype(int); cj = np.floor(py / cs).astype(int); P = []
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            gi = ci + di; gj = cj + dj; mi = np.mod(gi, cells); mj = np.mod(gj, cells); P.append(((gi + 0.08 + 0.84 * J[0, mj, mi]) * cs - px, (gj + 0.08 + 0.84 * J[1, mj, mi]) * cs - py, R[mj, mi]))
    best = np.full((n, n), 1e12, F); bx = by = br = np.zeros((n, n), F)
    for x, y, q in P: d = x * x + y * y; k = d < best; best = np.where(k, d, best); bx = np.where(k, x, bx); by = np.where(k, y, by); br = np.where(k, q, br)
    e = np.full((n, n), 1e9, F)
    for x, y, q in P: dx = x - bx; dy = y - by; l = np.sqrt(dx * dx + dy * dy); e = np.where(l > 1, np.minimum(e, ((bx + x) * dx + (by + y) * dy) / 2 / np.maximum(l, 1)), e)
    return np.maximum(e, 0).astype(F), br.astype(F), bx, by

def bake_crust():
    n = 1024; ppu = n / 256; e, rnd, bx, by = voro(n, 6, 71, 0.5); s = scan('rock_boulder_cracked', n, 1.0, flat=0.9); g = tile(scan('rock_ground_02', 512, 0.9), n, 72, 6)
    wid = 2.0 + 7.0 * smooth(0.35, 0.85, pnoise(n, 4, 73, 4)); e = e + (pnoise(n, 40, 74, 4) - 0.5) * 7; d = e - wid
    e2, r2, _, _ = voro(n, 13, 75, 0.55); hair = np.exp(-np.maximum(e2 + (pnoise(n, 60, 76, 3) - 0.5) * 4, 0) / 1.3) * smooth(0.45, 0.6, pnoise(n, 5, 77, 3))
    plate = smooth(-1, 7, d); dome = 1 - np.exp(-np.maximum(d, 0) / 16)
    q = np.sqrt(bx * bx + by * by) + (pnoise(n, 9, 78, 4) - 0.5) * 60; rope = (0.5 + 0.5 * np.sin(q / 4.2)) ** 0.7 * smooth(0.45, 0.7, pnoise(n, 5, 79, 3)) * plate      # ropy folds on some plates
    H = plate * 3.0 + dome * 4.5 + (rnd - 0.5) * 3.0 * plate + rope * 0.9 - hair * 1.2 * plate + pnoise(n, 14, 80, 4) * 2.4 * plate
    gx, gy = slope(blur(H, 0.9), ppu); a = grade(mix(s['alb'], g['alb'] / g['alb'].mean() * s['alb'].mean(), 0.5), (58, 56, 58), 0.12, 0.8)
    a = a * (0.75 + 0.5 * rnd)[..., None] * (0.35 + 0.65 * smooth(-2, 12, d))[..., None] * (1 - 0.5 * hair * plate)[..., None] * (0.8 + 0.3 * rope)[..., None]
    a = a * mix(np.ones(3, F), np.array([1.5, 0.86, 0.62], F), (np.exp(-np.maximum(d, 0) / 9) * 0.8)[..., None])                                                          # scorched, oxidised rims
    fl = pnoise(n, 9, 81, 5); heat = smooth(3, -5, d) * (0.45 + 0.75 * fl) * (0.55 + 0.45 * smooth(0.0, 9, wid - 2)); heat = np.maximum(heat, blur(heat, 5) * 0.55 * smooth(12, 0, d)); heat = np.maximum(heat, hair * plate * 0.3 * smooth(26, 4, d))
    emit('crust', fit(a, (56, 53, 54)), np.clip(gx, -2.5, 2.5) + (s['sx'] * 0.6 + g['sx'] * 0.6) * plate, np.clip(gy, -2.5, 2.5) + (s['sy'] * 0.6 + g['sy'] * 0.6) * plate, H, heat)

def bake_molten():
    """a lava lake seen from above: open melt drawn out along the current, under a thin torn skin whose cracks glow"""
    n = 1024; ppu = n / 256; yy, xx = np.mgrid[0:n, 0:n].astype(F)
    def at(f, x, y): return ndi.map_coordinates(f, [y, x], order=1, mode='grid-wrap')
    psi = blur(pnoise(n, 3, 91, 2), 12); vy, vx = -ndi.sobel(psi, 1, mode='wrap'), ndi.sobel(psi, 0, mode='wrap'); m = np.sqrt((vx ** 2 + vy ** 2).mean()); vx = 2.0 + 0.8 * vx / m; vy = 0.7 + 0.8 * vy / m   # a steady drift: no whirlpools
    x, y = xx.copy(), yy.copy(); fine = pnoise(n, 110, 92, 3, 0.7); acc = np.zeros((n, n), F)
    for i in range(72): x = x - at(vx, x, y) * 0.6; y = y - at(vy, x, y) * 0.6; acc += at(fine, x, y)
    flow = norm01(acc); x, y = xx + (x - xx) * 0.5, yy + (y - yy) * 0.5; mud = scan('mud_cracked_dry_03', n, 0.8, delight=0); g = scan('rock_boulder_cracked', n, 0.8)
    mh = blur(norm01(at(highpass(mud['h'], 40, 0), x, y)), 1.2); hair = smooth(0.4, 0.15, mh); e, rnd, _, _ = voro(n, 6, 96, 0.7); sx, sy = xx + (x - xx) * 0.8, yy + (y - yy) * 0.8
    wide = pnoise(n, 5, 93, 4); e = at(e, sx, sy) + (flow - 0.5) * 16 + (pnoise(n, 60, 97, 4, 0.6) - 0.5) * 12; seam = e - (3 + 36 * smooth(0.45, 0.95, wide))              # rafts of skin, open melt between them
    skin = smooth(-1.5, 4, seam); warm = smooth(0.2, 0.85, pnoise(n, 6, 94, 3)); near = np.exp(-np.maximum(seam, 0) / 11); gr = norm01(highpass(g['h'], 10, 0))
    film = smooth(0.45, 0.9, flow) * smooth(0.3, 0.7, pnoise(n, 9, 98, 3)); melt = 0.68 + 0.5 * (flow - 0.5) + 0.12 * smooth(0, -26, seam) - 0.5 * film * smooth(-34, -4, seam)
    crust = 0.05 + 0.1 * flow + 0.1 * (gr - 0.5) + 0.32 * near * (0.6 + 0.8 * flow) + hair * (0.16 + 0.42 * warm) * (0.5 + 0.5 * near + 0.3 * warm) + blur(hair, 5) * 0.2 * warm
    T = np.clip(mix(melt, crust, skin), 0, 1); ck = mh
    ramp = np.array([[30, 24, 24], [70, 24, 16], [150, 36, 9], [222, 82, 13], [250, 142, 32], [255, 208, 104]], F); k = np.linspace(0, 1, 6)
    a = srgb2lin(np.dstack([np.interp(T, k, ramp[:, i]) for i in range(3)]) / 255)
    H = skin * (1.6 + 1.2 * ck + 0.5 * gr) + flow * 0.9; gx, gy = slope(blur(H, 1.0), ppu)
    emit('molten', a, gx, gy, H)

if __name__ == '__main__':
    for k in ARGS.get('only', ','.join(UNITS)).split(','): print(k, flush=True); globals()['bake_' + k]()
