#!/usr/bin/env python3
"""GROUND baker, AAA pass: photo-scanned CC0 materials (Poly Haven) relit with the game's top-left sun.

   python3 tools/bake/ground_fetch.py                       # once: source sets into /tmp/aaa/ground/src (not in the repo)
   python3 tools/bake/ground2.py [what=mats,craters,fiss,decor,water] [biomes=hive,ash,frost] [only=hive-0,...] \
                                 [src=/tmp/aaa/ground/src] [out=assets/painted] [n=2048] [prev=dir]

   Everything is deterministic (seeded numpy RNG). Per biome it writes
     gm-<biome>-<i>.webp     four seamless materials, 2048 px = 512 world units, lit, self-shadowed
     gm-<biome>-<i>m.webp    blend-height mask of materials 1..3 (grey; the game turns it into alpha)
   plus craters, fissure strips and water/mud sprites (see the functions below and docs/aaa/ground.md).
   Light: key from the top-left of the screen, ~42 degrees up, slightly warm; cool fill. Shadows fall to the bottom-right."""
import os, sys, json, math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ARGS = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = ARGS.get('src', '/tmp/aaa/ground/src')
OUT = ARGS.get('out', os.path.join(HERE, '../../assets/painted'))
PREV = ARGS.get('prev')
N = int(ARGS.get('n', 2048))
L = np.array([-0.6, -0.8, 0.9]); L = L / np.linalg.norm(L)          # toward the light, image axes (x right, y down, z up)
LXY = L[:2] / np.hypot(L[0], L[1]); TAN = L[2] / np.hypot(L[0], L[1])
SUN = np.array([1.05, 1.0, 0.93], np.float32); SKY = np.array([0.92, 0.98, 1.08], np.float32)

# ---------------------------------------------------------------- helpers
def srgb2lin(c): c = np.asarray(c, np.float32); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def lin2srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)
def smooth(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def blur(a, s, wrap=True): return ndi.gaussian_filter(a, s, mode='wrap' if wrap else 'nearest')
def norm01(a, lo=1, hi=99): p0, p1 = np.percentile(a, [lo, hi]); return np.clip((a - p0) / max(1e-6, p1 - p0), 0, 1).astype(np.float32)

def pnoise(n, cells, seed, octaves=4, gain=0.5):
    """periodic value-noise fBm on an n x n grid, in [0, 1]"""
    out = np.zeros((n, n), np.float32); amp = 1.0; tot = 0.0; c = cells
    for o in range(octaves):
        r = np.random.default_rng(seed * 1013 + o * 7919 + c)
        g = r.random((c, c), dtype=np.float32)
        g = np.pad(g, ((1, 2), (1, 2)), mode='wrap')
        z = ndi.zoom(g, n / c, order=3, mode='nearest', grid_mode=False)
        k = n / c; a = int(round(k)); z = z[a:a + n, a:a + n] if z.shape[0] >= a + n else np.resize(z, (n, n))
        out += z * amp; tot += amp; amp *= gain; c *= 2
        if c > n: break
    out /= tot
    return norm01(out, 0.5, 99.5)

def load_set(name, P):
    """a Poly Haven set resized to P x P: albedo (linear), height 0..1, normal (image axes), ao, rough"""
    def im(kind, mode):
        i = Image.open(os.path.join(SRC, f'{name}_{kind}.jpg')).convert(mode)
        return np.asarray(i.resize((P, P), Image.LANCZOS if i.size[0] >= P else Image.BICUBIC), np.float32) / 255
    alb = srgb2lin(im('diff', 'RGB')); h = im('disp', 'L'); nor = im('nor', 'RGB') * 2 - 1; arm = im('arm', 'RGB')
    nor[..., 1] *= -1                                      # OpenGL normal map: +Y is up in the image; ours is y down
    nor /= np.maximum(1e-6, np.linalg.norm(nor, axis=2, keepdims=True))
    return dict(alb=alb, h=h, nor=nor, ao=arm[..., 0], rough=arm[..., 1])

def synth(src, n, seed, cells=5, band=0.16, hk=0.35):
    """Re-tile a seamless source (period P px) into a seamless n x n output that does not repeat: a periodic, warped Voronoi
       partition where every cell reads the source at its own random offset; cells meet with a height-aware blend."""
    P = src['h'].shape[0]; r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    wx = (pnoise(n, 4, seed + 1, 3) - 0.5) * n / cells * 0.9; wy = (pnoise(n, 4, seed + 2, 3) - 0.5) * n / cells * 0.9
    px = xx + wx; py = yy + wy; cs = n / cells
    jx = r.random((cells, cells)).astype(np.float32); jy = r.random((cells, cells)).astype(np.float32)
    ox = r.integers(0, P, (cells, cells)); oy = r.integers(0, P, (cells, cells))
    ci = np.floor(px / cs).astype(np.int32); cj = np.floor(py / cs).astype(np.int32)
    D = []; SX = []; SY = []
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            gi = ci + di; gj = cj + dj; mi = np.mod(gi, cells); mj = np.mod(gj, cells)
            sx = (gi + 0.15 + 0.7 * jx[mj, mi]) * cs; sy = (gj + 0.15 + 0.7 * jy[mj, mi]) * cs
            D.append(np.hypot(px - sx, py - sy))
            # source coordinate: position relative to the (unwrapped) seed plus the cell's offset, so a cell is continuous across the wrap
            SX.append(np.mod(np.round(xx - sx).astype(np.int64) + ox[mj, mi], P)); SY.append(np.mod(np.round(yy - sy).astype(np.int64) + oy[mj, mi], P))
    D = np.stack(D); order = np.argsort(D, axis=0)[:3]
    d = np.take_along_axis(D, order, 0); sx = np.take_along_axis(np.stack(SX), order, 0); sy = np.take_along_axis(np.stack(SY), order, 0)
    del D, SX, SY
    B = band * cs
    hs = [src['h'][sy[k], sx[k]] for k in range(3)]
    w = np.stack([np.clip(1 - (d[k] - d[0]) / B, 0, 1) + hk * hs[k] for k in range(3)])
    w = np.exp((w - w.max(0)) * 18.0) * (np.stack([d[k] - d[0] for k in range(3)]) < B)      # sharp, height-led pick inside the band
    w /= w.sum(0)
    out = {}
    for key in src:
        a = src[key]; acc = 0
        for k in range(3): acc = acc + a[sy[k], sx[k]] * (w[k][..., None] if a.ndim == 3 else w[k])
        out[key] = acc.astype(np.float32)
    out['nor'] /= np.maximum(1e-6, np.linalg.norm(out['nor'], axis=2, keepdims=True))
    return out

def grade(alb, target, keep=0.6, contrast=1.0, sat=1.0):
    """move a linear albedo to a target mean colour (sRGB triple), keeping `keep` of its own chroma variation"""
    t = srgb2lin(np.array(target, np.float32)); m = alb.reshape(-1, 3).mean(0); y = lum(alb); ym = float(y.mean())
    rel = alb / m; ly = (y / ym)[..., None]
    out = t * np.power(np.maximum(ly, 1e-4), contrast) * np.power(np.maximum(rel / np.maximum(ly, 1e-4), 1e-4), keep)
    if sat != 1.0: g = lum(out)[..., None]; out = g + (out - g) * sat
    return np.clip(out, 0, 1).astype(np.float32)

def shadow_map(H, length, wrap=True, soft=0.16):
    """soft cast shadows of a height field (px units): march toward the light"""
    sh = np.zeros_like(H); t = 1.0
    while t <= length:
        dx = int(round(LXY[0] * t)); dy = int(round(LXY[1] * t))
        if wrap: q = np.roll(H, (-dy, -dx), (0, 1))
        else:
            q = np.full_like(H, -1e9); h, w = H.shape
            ys0, ys1 = max(0, -dy), min(h, h - dy); xs0, xs1 = max(0, -dx), min(w, w - dx)
            q[ys0:ys1, xs0:xs1] = H[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx]
        np.maximum(sh, (q - H - t * TAN) / (0.6 + soft * t), out=sh)
        t += 1 if t < 12 else 2 if t < 30 else 3
    return blur(1 - np.clip(sh, 0, 1), 0.8, wrap)

def height_normal(H, strength=1.0, wrap=True):
    m = 'wrap' if wrap else 'nearest'
    gx = ndi.sobel(H, 1, mode=m) / 8 * strength; gy = ndi.sobel(H, 0, mode=m) / 8 * strength
    n = np.stack([-gx, -gy, np.ones_like(H)], 2); return n / np.linalg.norm(n, axis=2, keepdims=True)

def relight(alb, H, nor, ao=None, rough=None, amb=0.5, sh_len=40, sh_str=0.8, ao_k=0.8, spec=0.05, shine=24, wrap=True, emis=None, cavity=0.0):
    """albedo (linear) x (cool ambient x AO + warm sun x N.L x cast shadow) + specular -> sRGB float"""
    nl = np.clip(nor @ L, 0, None) / L[2]
    sh = shadow_map(H, sh_len, wrap) if sh_len else 1.0
    sh = 1 - sh_str * (1 - sh)
    a = 1.0 if ao is None else 1 - ao_k * (1 - ao)
    if cavity:                                           # extra occlusion in hollows, from the height field itself
        c = np.clip((blur(H, 6, wrap) - H) * cavity, 0, 1); a = a * (1 - 0.6 * c)
    hv = L + np.array([0, 0, 1.0]); hv /= np.linalg.norm(hv)
    r = 0.8 if rough is None else rough
    sp = np.power(np.clip(nor @ hv, 0, 1), shine * (1.7 - r)) * spec * (1 - r) * 2 * sh
    sky = 0.75 + 0.25 * nor[..., 2]
    lit = (amb * a * sky)[..., None] * SKY + ((1 - amb) * nl * sh * (0.5 + 0.5 * a))[..., None] * SUN
    out = alb * lit + sp[..., None] * SUN
    if emis is not None: out = out + emis
    return lin2srgb(out)

def save(arr, name, q=90, alpha=None):
    a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    if alpha is not None: a = np.dstack([a, (np.clip(alpha, 0, 1) * 255 + 0.5).astype(np.uint8)])
    im = Image.fromarray(a)
    os.makedirs(OUT, exist_ok=True); p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=q, method=6, exact=False)
    print('wrote', name + '.webp', im.size, os.path.getsize(p) // 1024, 'KB', flush=True)
    if PREV:
        os.makedirs(PREV, exist_ok=True); pv = im.convert('RGBA')
        if alpha is not None:
            bg = Image.new('RGBA', pv.size, (110, 100, 96, 255)); bg.alpha_composite(pv); pv = bg
        pv.convert('RGB').resize((min(1024, pv.size[0]), int(min(1024, pv.size[0]) * pv.size[1] / pv.size[0])), Image.LANCZOS).save(os.path.join(PREV, name + '.jpg'), quality=90)

# ---------------------------------------------------------------- materials
# One entry per material: src set, reps (how many times the source spans the 512-unit tile), albedo target (sRGB mean),
# depth (height range in output px), nstr (normal-map strength), and look tweaks. Material 0 is the base; 1..3 are layered
# over it by the game's world-space splat (js/07k-ground.js), each with a blend-height mask.
MATS = {
  'hive': [
    dict(src='dry_ground_01',            reps=2.0, col=(0.52, 0.39, 0.31), keep=0.55, depth=9, nstr=1.5, contrast=0.9),             # cracked dry clay
    dict(src='red_laterite_soil_stones', reps=2.0, col=(0.47, 0.31, 0.23), keep=0.7,  depth=7, nstr=1.2, contrast=0.9),             # red-brown soil
    dict(src='rock_ground',              reps=2.0, col=(0.42, 0.38, 0.35), keep=0.6,  depth=10, nstr=1.3, contrast=1.0),            # gravel and scree
    dict(src='brown_mud_03',             reps=1.5, col=(0.27, 0.21, 0.17), keep=0.6,  depth=10, nstr=1.0, contrast=0.9, spec=0.16), # dark damp soil
  ],
  'ash': [
    dict(src='rock_ground_02',    reps=2.0, col=(0.31, 0.295, 0.29), keep=0.25, depth=9,  nstr=1.3, contrast=1.0),                  # volcanic grit
    dict(src='aerial_beach_01',   reps=0.75, col=(0.47, 0.455, 0.45), keep=0.2, depth=14, nstr=2.2, contrast=0.7),                  # drifts of fine ash
    dict(src='dry_riverbed_rock', reps=1.5, col=(0.2, 0.19, 0.195), keep=0.2,  depth=16, nstr=1.6, contrast=1.1, spec=0.14),        # basalt slabs
    dict(src='rock_ground',       reps=2.0, col=(0.24, 0.215, 0.21), keep=0.3,  depth=11, nstr=1.4, contrast=1.1),                  # cinders and scree
  ],
  'frost': [
    dict(src='aerial_beach_01',   reps=1.0, col=(0.86, 0.885, 0.92), keep=0.3, depth=12, nstr=1.6, contrast=0.5, amb=0.56),         # wind-packed snow (sastrugi)
    dict(src='snow_02',           reps=1.0, col=(0.6, 0.7, 0.78),  keep=0.3, depth=3,  nstr=0.5, contrast=0.5, proc='ice'),         # exposed ice
    dict(src='snow_03',           reps=2.0, col=(0.6, 0.61, 0.62), keep=0.8, depth=9,  nstr=1.3, contrast=0.9),                     # frozen gravel under thin snow
    dict(src='rock_boulder_dry',  reps=1.5, col=(0.33, 0.345, 0.37), keep=0.3, depth=14, nstr=1.5, contrast=1.0),                   # dark rock showing through
  ],
}
SEED = {'hive': 101, 'ash': 202, 'frost': 303}

def bake_material(bio, i, m):
    P = int(round(N / m['reps'])); src = load_set(m['src'], P)
    s = synth(src, N, SEED[bio] * 10 + i, cells=max(3, int(round(m['reps'] * 3))))
    alb = grade(s['alb'], m['col'], m.get('keep', 0.6), m.get('contrast', 1.0), m.get('sat', 1.0))
    h = norm01(s['h'], 0.5, 99.5); nor = s['nor'].copy(); nor[..., :2] *= m['nstr']; nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    ao = s['ao']; rough = s['rough']; emis = None
    if m.get('proc') == 'ice': alb, h, nor, ao, rough = proc_ice(bio, i, alb, h, nor)
    H = h * m['depth']
    # blend the photographed normal with the slope of the synthesised height so cast shadows and shading agree
    hn = height_normal(H, 0.6); nor = nor + hn * 0.5; nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    img = relight(alb, H, nor, ao, rough, amb=m.get('amb', 0.5), sh_len=m.get('sh', 36), spec=m.get('spec', 0.05), cavity=m.get('cav', 0.08))
    save(img, f'gm-{bio}-{i}', q=int(ARGS.get('q', 90)))
    if i:                                               # blend height: detail from the material, clumps from two noise octaves
        bh = 0.5 * norm01(blur(h, 1.5)) + 0.3 * pnoise(N, 6, SEED[bio] + 40 + i, 4) + 0.2 * pnoise(N, 24, SEED[bio] + 50 + i, 3)
        bh = norm01(bh, 0.5, 99.5); g = np.dstack([bh] * 3)
        a = (np.clip(g, 0, 1) * 255 + 0.5).astype(np.uint8); im = Image.fromarray(a).resize((N // 2, N // 2), Image.LANCZOS)
        p = os.path.join(OUT, f'gm-{bio}-{i}m.webp'); im.save(p, 'WEBP', quality=88, method=6); print('wrote', os.path.basename(p), os.path.getsize(p) // 1024, 'KB', flush=True)

def proc_ice(bio, i, alb, h, nor):
    """exposed lake ice: deep blue-grey body, milky frozen-in clouds, white fracture planes, a few wind-polished snow streaks"""
    seed = SEED[bio] * 10 + i; n = N
    cloud = pnoise(n, 5, seed + 3, 5); fine = pnoise(n, 40, seed + 4, 4); streak = pnoise(n, 3, seed + 5, 3)
    # fracture network: ridges of two warped noise fields (thin lines where the field crosses 0.5)
    f1 = pnoise(n, 7, seed + 6, 3); f2 = pnoise(n, 11, seed + 7, 3)
    c1 = np.exp(-np.abs(f1 - 0.5) / 0.004) * smooth(0.35, 0.6, pnoise(n, 4, seed + 8, 2)); c2 = np.exp(-np.abs(f2 - 0.5) / 0.003) * smooth(0.45, 0.7, pnoise(n, 5, seed + 9, 2))
    crack = np.clip(c1 + 0.7 * c2, 0, 1); halo = np.clip(blur(crack, 5) * 3.5, 0, 1)
    deep = srgb2lin(np.array([0.36, 0.5, 0.6], np.float32)); milk = srgb2lin(np.array([0.74, 0.82, 0.87], np.float32)); white = srgb2lin(np.array([0.9, 0.93, 0.95], np.float32))
    t = smooth(0.35, 0.8, cloud)[..., None]
    a = deep * (1 - t) + milk * t
    a = a * (0.9 + 0.2 * fine[..., None])
    a = a + (white - a) * np.clip(halo * 0.45 + crack * 0.9, 0, 1)[..., None]
    snow = smooth(0.62, 0.85, streak * 0.7 + h * 0.5)[..., None]; a = a + (white - a) * snow * 0.85
    hh = 0.5 + 0.08 * (fine - 0.5) - 0.25 * crack + 0.35 * snow[..., 0] * h
    nn = height_normal(hh * 6, 1.0)
    rough = np.clip(0.18 + 0.5 * snow[..., 0] + 0.3 * halo + 0.15 * t[..., 0], 0, 1).astype(np.float32)
    return a.astype(np.float32), norm01(hh), nn, np.ones((n, n), np.float32), rough

def bake_mats(biomes, only):
    for b in biomes:
        for i, m in enumerate(MATS[b]):
            if only and f'{b}-{i}' not in only: continue
            bake_material(b, i, m)

# ---------------------------------------------------------------- main
def main():
    what = ARGS.get('what', 'mats').split(','); biomes = ARGS.get('biomes', 'hive,ash,frost').split(','); only = ARGS['only'].split(',') if 'only' in ARGS else None
    if 'mats' in what: bake_mats(biomes, only)
    for k in what:
        f = globals().get('bake_' + k)
        if k != 'mats' and f: f(biomes, only)

if __name__ == '__main__': main()
