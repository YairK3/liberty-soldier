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
        z = ndi.zoom(g, n / c, order=3, mode='grid-wrap', grid_mode=True)   # exactly periodic
        if z.shape[0] != n: z = np.resize(z, (n, n))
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
    dict(src='dry_ground_01',            reps=2.0, col=(0.45, 0.385, 0.34), keep=0.5, depth=9, nstr=1.5, contrast=0.85),             # cracked dry clay
    dict(src='red_laterite_soil_stones', reps=2.0, col=(0.43, 0.34, 0.285), keep=0.55, depth=7, nstr=1.2, contrast=0.85),             # red-brown soil
    dict(src='rock_ground',              reps=2.0, col=(0.40, 0.375, 0.355), keep=0.5, depth=10, nstr=1.3, contrast=0.9),            # gravel and scree
    dict(src='brown_mud_03',             reps=1.5, col=(0.33, 0.285, 0.25), keep=0.5, depth=10, nstr=1.0, contrast=0.85, spec=0.16), # dark damp soil
    dict(src='brown_mud_03', n=1024, reps=1.0, col=(0.27, 0.235, 0.205), keep=0.5, depth=9, nstr=1.2, contrast=0.9, spec=0.45, wet=0.42,
         pud=(0.20, 0.215, 0.215)),                                                                                                 # 4: wet mud with puddles (terrain patches)
    dict(src='brown_mud_03', n=1024, reps=1.0, col=(0.2, 0.2, 0.17), keep=0.3, depth=2, nstr=0.3, proc='water'),                    # 5: shallow water
  ],
  'ash': [
    dict(src='rock_ground_02',    reps=2.0, col=(0.31, 0.295, 0.29), keep=0.25, depth=9,  nstr=1.3, contrast=1.0),                  # volcanic grit
    dict(src='aerial_beach_01',   reps=0.75, col=(0.40, 0.39, 0.385), keep=0.2, depth=14, nstr=2.2, contrast=0.7),                  # drifts of fine ash
    dict(src='dry_riverbed_rock', reps=1.5, col=(0.25, 0.24, 0.245), keep=0.2, depth=16, nstr=1.6, contrast=1.0, spec=0.14),        # basalt slabs
    dict(src='rock_ground',       reps=2.0, col=(0.28, 0.265, 0.26), keep=0.3, depth=11, nstr=1.4, contrast=1.0),                  # cinders and scree
    dict(src='brown_mud_03', n=1024, reps=1.0, col=(0.2, 0.195, 0.195), keep=0.2, depth=9, nstr=1.2, contrast=0.9, spec=0.45, wet=0.4,
         pud=(0.17, 0.18, 0.19)),                                                                                                  # 4: wet ash mud with puddles
  ],
  'frost': [
    dict(src='aerial_beach_01',   reps=1.0, col=(0.875, 0.885, 0.9), keep=0.3, depth=12, nstr=1.6, contrast=0.5, amb=0.56),         # wind-packed snow (sastrugi)
    dict(src='snow_02',           reps=1.0, col=(0.6, 0.7, 0.78),  keep=0.3, depth=3,  nstr=0.5, contrast=0.5, proc='ice', spec=0.3),         # exposed ice
    dict(src='rock_ground_02',    reps=2.0, col=(0.64, 0.65, 0.67), keep=0.3, depth=8,  nstr=1.2, contrast=0.7, snowcap=0.5),                     # frozen gravel under thin snow
    dict(src='rock_ground',       reps=2.0, col=(0.47, 0.48, 0.5), keep=0.3, depth=10, nstr=1.3, contrast=0.85, snowcap=0.3),                   # dark rock showing through
    dict(src='snow_03', n=1024, reps=1.0, col=(0.86, 0.872, 0.89), keep=0.2, depth=30, nstr=0.4, contrast=0.3, proc='powder', amb=0.5), # 4: deep powder snow
  ],
}
SEED = {'hive': 101, 'ash': 202, 'frost': 303}

def bake_material(bio, i, m):
    global N
    N0 = N; N = int(m.get('n', N0) * N0 / 2048)          # the extra layers are 1024 px = 256 world units
    try: _bake_material(bio, i, m)
    finally: N = N0

def _bake_material(bio, i, m):
    P = int(round(N / m['reps'])); src = load_set(m['src'], P); seed = SEED[bio] * 10 + i
    s = synth(src, N, seed, cells=max(3, int(round(m['reps'] * 3))))
    alb = grade(s['alb'], m['col'], m.get('keep', 0.6), m.get('contrast', 1.0), m.get('sat', 1.0))
    h = norm01(s['h'], 0.5, 99.5); nor = s['nor'].copy(); nor[..., :2] *= m['nstr']; nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    ao = s['ao']; rough = s['rough']; emis = None; bh_src = h
    if m.get('proc'): alb, h, nor, ao, rough = globals()['proc_' + m['proc']](bio, i, alb, h, nor)
    if m.get('proc'): bh_src = h
    if m.get('snowcap'):                                # wind-blown snow caught in the hollows between the stones
        hs = blur(h, 1.5); lvl = np.percentile(hs, m['snowcap'] * 100); sn = (smooth(lvl + 0.04, lvl - 0.03, hs) * (0.6 + 0.4 * pnoise(N, 9, seed + 21, 3)))[..., None]
        alb = alb * (1 - sn) + srgb2lin(np.array([0.87, 0.895, 0.925], np.float32)) * sn
        h = np.maximum(h, lvl - 0.02 + 0.3 * (h - lvl)); rough = np.clip(rough + 0.3 * sn[..., 0], 0, 1)
    if m.get('wet'):                                    # standing water in the low ground: flat, dark, mirrors the sky
        hs = blur(h, 2.5); lvl = np.percentile(hs, m['wet'] * 100); pud = smooth(lvl + 0.015, lvl - 0.02, hs)[..., None]
        sky = srgb2lin(np.array(m['pud'], np.float32)) * (0.8 + 0.5 * pnoise(N, 4, seed + 7, 3))[..., None]
        alb = alb * (1 - 0.35 * smooth(lvl + 0.2, lvl, hs)[..., None])                      # damp margin round each puddle
        alb = alb * (1 - pud) + sky * pud; p2 = pud[..., 0]
        h = np.maximum(h, lvl) ; nor = nor * (1 - pud) + np.array([0, 0, 1.0], np.float32) * pud; nor /= np.linalg.norm(nor, axis=2, keepdims=True)
        rough = np.clip(rough * 0.45, 0, 1) * (1 - p2) + 0.9 * p2; ao = ao * (1 - p2) + p2      # the sky colour is already in the albedo: no glare on the flat
    H = h * m['depth']
    # blend the photographed normal with the slope of the synthesised height so cast shadows and shading agree
    hn = height_normal(H, 0.6); nor = nor + hn * 0.5; nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    img = relight(alb, H, nor, ao, rough, amb=m.get('amb', 0.5), sh_len=m.get('sh', 36), spec=m.get('spec', 0.05), cavity=m.get('cav', 0.08))
    save(img, f'gm-{bio}-{i}', q=int(ARGS.get('q', 90)))
    if i:                                               # blend height: detail from the material, clumps from two noise octaves
        bh = 0.5 * norm01(blur(bh_src, 1.5)) + 0.3 * pnoise(N, 6, SEED[bio] + 40 + i, 4) + 0.2 * pnoise(N, 24, SEED[bio] + 50 + i, 3)
        bh = norm01(bh, 0.5, 99.5); g = np.dstack([bh] * 3)
        a = (np.clip(g, 0, 1) * 255 + 0.5).astype(np.uint8); im = Image.fromarray(np.pad(a, ((16, 16), (16, 16), (0, 0)), mode='wrap')).resize((N // 2 + 16, N // 2 + 16), Image.LANCZOS).crop((8, 8, N // 2 + 8, N // 2 + 8))   # resized with wrap-around, so the mask tiles
        p = os.path.join(OUT, f'gm-{bio}-{i}m.webp'); im.save(p, 'WEBP', quality=88, method=6); print('wrote', os.path.basename(p), os.path.getsize(p) // 1024, 'KB', flush=True)

def voronoi_edge(n, cells, seed, warp=0.5):
    """periodic F2 - F1 of a jittered grid (px), warped: thin where two cells meet"""
    r = np.random.default_rng(seed); cs = n / cells
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    px = xx + (pnoise(n, 4, seed + 1, 3) - 0.5) * cs * warp; py = yy + (pnoise(n, 4, seed + 2, 3) - 0.5) * cs * warp
    jx = r.random((cells, cells)).astype(np.float32); jy = r.random((cells, cells)).astype(np.float32)
    ci = np.floor(px / cs).astype(np.int32); cj = np.floor(py / cs).astype(np.int32)
    d1 = np.full((n, n), 1e9, np.float32); d2 = d1.copy()
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            gi = ci + di; gj = cj + dj; mi = np.mod(gi, cells); mj = np.mod(gj, cells)
            d = np.hypot(px - (gi + 0.1 + 0.8 * jx[mj, mi]) * cs, py - (gj + 0.1 + 0.8 * jy[mj, mi]) * cs)
            d2 = np.minimum(d2, np.maximum(d1, d)); d1 = np.minimum(d1, d)
    return d2 - d1

def proc_ice(bio, i, alb, h, nor):
    """exposed lake ice: a dark grey-blue body you look into, faint white fracture planes under curving hairline cracks,
       frozen-in bubbles and a thin dusting of wind-blown snow"""
    seed = SEED[bio] * 10 + i; n = N; k = n / 2048
    mott = 0.6 * pnoise(n, 5, seed + 3, 4) + 0.4 * pnoise(n, 22, seed + 4, 3)
    e1 = voronoi_edge(n, 4, seed + 5, 1.6); e2 = voronoi_edge(n, 9, seed + 6, 1.4)        # strongly warped: cracks curve, plates never read as polygons
    part = smooth(0.35, 0.65, pnoise(n, 3, seed + 8, 2)); fade = 0.35 + 0.65 * smooth(0.3, 0.7, pnoise(n, 6, seed + 14, 3))
    line = (0.7 * np.exp(-e1 / (1.1 * k)) + 0.5 * np.exp(-e2 / (0.8 * k)) * part) * fade
    plane = (np.exp(-e1 / (14 * k)) * 0.4 + np.exp(-e2 / (7 * k)) * 0.22 * part) * fade   # the fracture plane seen through the ice
    side = smooth(-0.3, 0.3, ndi.sobel(blur(e1, 3), 1, mode='wrap') * 0.5)
    plane = plane * (0.3 + 0.7 * side)
    r = np.random.default_rng(seed + 9); bub = np.zeros((n, n), np.float32)
    ys = r.integers(0, n, 1400); xs = r.integers(0, n, 1400); bub[ys, xs] = r.random(1400) ** 2 * 60
    bub = np.clip(blur(bub, 1.3 * k) + 0.4 * blur(bub, 3.5 * k), 0, 1) * smooth(0.45, 0.7, pnoise(n, 5, seed + 10, 3))
    deep = srgb2lin(np.array([0.36, 0.42, 0.46], np.float32)); pale = srgb2lin(np.array([0.55, 0.61, 0.65], np.float32)); white = srgb2lin(np.array([0.86, 0.89, 0.91], np.float32))
    a = deep + (pale - deep) * smooth(0.2, 0.85, mott)[..., None]
    a = a + (white - a) * np.clip(plane * 0.7 + bub * 0.5, 0, 0.8)[..., None]
    a = a + (white - a) * np.clip(line, 0, 1)[..., None] * 0.8
    st = pnoise(n, 20, seed + 11, 3); st = norm01(ndi.gaussian_filter(st, (2.5 * k, 60 * k), mode='wrap'), 0.5, 99.5)
    st = 0.8 * st + 0.2 * pnoise(n, 48, seed + 12, 3)
    snow = smooth(0.62, 0.86, st) * 0.85                                                  # thin, soft-edged dusting lying along the wind
    sn = srgb2lin(np.array([0.88, 0.905, 0.93], np.float32)) * (0.94 + 0.12 * pnoise(n, 64, seed + 13, 2))[..., None]
    a = a * (1 - snow[..., None]) + sn * snow[..., None]
    hh = 0.3 - 0.15 * np.clip(line, 0, 1) + 0.02 * (mott - 0.5) + snow * 0.25
    nn = height_normal(hh * 7 * k, 1.0)
    rough = np.clip(0.15 + 0.7 * snow + 0.4 * np.clip(line + plane, 0, 1), 0, 1).astype(np.float32)
    return a.astype(np.float32), norm01(hh), nn, np.ones((n, n), np.float32), rough

def proc_water(bio, i, alb, h, nor):
    """shallow standing water: the muddy bed shows through dimly, the surface carries soft sky light and fine wind ripples"""
    seed = SEED[bio] * 10 + i; n = N; k = n / 1024
    bed = blur(lum(alb), 4 * k); bed = (bed / bed.mean())[..., None]
    murk = srgb2lin(np.array([0.13, 0.17, 0.15], np.float32)); sky = srgb2lin(np.array([0.3, 0.36, 0.39], np.float32))
    cl = smooth(0.3, 0.85, pnoise(n, 3, seed + 3, 3))[..., None]
    a = murk * (0.75 + 0.25 * bed) * (1 - 0.55 * cl) + sky * cl * 0.55
    rp = pnoise(n, 26, seed + 4, 2); rp = norm01(ndi.gaussian_filter(rp, (2.2 * k, 11 * k), mode='wrap'), 0.5, 99.5)
    hh = 0.5 + 0.5 * (rp - 0.5) * smooth(0.35, 0.7, pnoise(n, 5, seed + 5, 2))        # ripples only where the breeze touches
    nn = height_normal(hh * 5 * k, 1.0)
    return a.astype(np.float32), norm01(hh), nn, np.ones((n, n), np.float32), np.full((n, n), 0.12, np.float32)

def proc_powder(bio, i, alb, h, nor):
    """deep, soft powder snow: rounded pillows with a fine wind crust"""
    seed = SEED[bio] * 10 + i; n = N
    big = 0.7 * pnoise(n, 4, seed + 3, 3) + 0.3 * pnoise(n, 11, seed + 4, 2)
    hh = norm01(big + 0.02 * h + 0.025 * pnoise(n, 90, seed + 5, 2))
    a = alb.reshape(-1, 3).mean(0) * (0.975 + 0.05 * pnoise(n, 40, seed + 6, 2))[..., None]   # clean snow: no stones showing
    return np.clip(a, 0, 1).astype(np.float32), hh, height_normal(hh * 16 * n / 1024, 1.0), np.ones((n, n), np.float32), np.full((n, n), 0.7, np.float32)

def bake_mats(biomes, only):
    for b in biomes:
        for i, m in enumerate(MATS[b]):
            if only and f'{b}-{i}' not in only: continue
            bake_material(b, i, m)

# ---------------------------------------------------------------- craters
# crater2-<biome>-<0..2>.webp: RGBA, 768 px, rim crest at 0.3 of the side from the centre. A height field (bowl, raised
# uneven rim, slumped walls, ejecta rays) carrying the biome's own gravel, lit like everything else; the apron fades out
# in rays and the rim's cast shadow is kept as dark alpha so it falls on whatever ground lies under the sprite.
CRATER = {
  'hive':  dict(src='rock_ground', col=(0.40, 0.325, 0.28), burn=(0.13, 0.105, 0.09)),
  'ash':   dict(src='rock_ground', col=(0.3, 0.285, 0.28), burn=(0.09, 0.085, 0.085)),
  'frost': dict(src='rock_ground', col=(0.5, 0.5, 0.52), burn=(0.2, 0.2, 0.21), snow=(0.86, 0.885, 0.92)),
}
def bake_craters(biomes, only):
    S = 768; R = S * 0.3
    for b in biomes:
        c = CRATER[b]; src = load_set(c['src'], 512)
        for v in range(3):
            if only and f'crater-{b}-{v}' not in only and f'crater-{b}' not in only: continue
            seed = SEED[b] * 100 + v; r = np.random.default_rng(seed)
            yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); dx = xx - S / 2; dy = yy - S / 2
            wob = 1 + 0.16 * (pnoise(S, 3, seed + 1, 2) - 0.5) + 0.05 * (pnoise(S, 9, seed + 2, 2) - 0.5)
            rr = np.hypot(dx, dy) / R / wob; ang = np.arctan2(dy, dx)
            def ring(m, sm):                             # periodic 1-D noise over the angle
                t = r.random(m).astype(np.float32); t = ndi.gaussian_filter1d(np.tile(t, 3), sm)[m:2 * m]; t = (t - t.min()) / (t.max() - t.min())
                return np.interp((ang / (2 * np.pi) + 0.5) * m, np.arange(m + 1), np.append(t, t[0]))
            rays = ring(96, 1.6) * 0.65 + ring(360, 1.2) * 0.35; rimv = 0.6 + 0.8 * ring(24, 1.5)
            ox = r.integers(0, 512); oy = r.integers(0, 512); ti = (np.mod(yy.astype(int) + oy, 512), np.mod(xx.astype(int) + ox, 512))
            mh = src['h'][ti]; mn = src['nor'][ti]; fine = pnoise(S, 40, seed + 3, 3)
            D = 95 + 14 * v; bowl = -D * np.clip(1 - (rr / 0.95) ** 2.0, 0, 1) ** 0.85
            rim = 26 * rimv * np.where(rr < 1, np.exp(-((rr - 1) / 0.14) ** 2), np.exp(-(rr - 1) / 0.2))
            ej = smooth(1.66, 1.0, rr) * (rays * 6.0 + 2.0) * smooth(0.9, 1.05, rr)
            H = bowl + rim + ej * (0.6 + fine) + mh * 5 + 4 * (pnoise(S, 14, seed + 4, 3) - 0.5) * smooth(1.0, 0.5, rr)
            H = H + 2.5 * (ring(180, 1.0) - 0.5) * smooth(0.25, 0.7, rr) * smooth(1.0, 0.8, rr)                   # slump gullies on the wall
            nor = height_normal(H, 1.0, wrap=False) + mn * np.array([0.5, 0.5, 0], np.float32); nor /= np.linalg.norm(nor, axis=2, keepdims=True)
            alb = grade(src['alb'][ti], c['col'], 0.4, 0.9)
            alb = alb * (1.06 - 0.16 * rays * smooth(1.0, 1.25, rr))[..., None]                                    # fresher, paler spoil thrown along the rays
            burn = (smooth(0.9, 0.1, rr) * 0.55 + 0.2 * smooth(1.2, 0.9, rr) * fine)[..., None]
            alb = alb * (1 - burn) + srgb2lin(np.array(c['burn'], np.float32)) * burn
            if 'snow' in c:                              # frost: snow blown back over the apron, dark earth in the bowl and on the rays
                sn = np.maximum(smooth(1.02, 1.3, rr) * smooth(0.6, 0.3, rays * 0.6 + fine * 0.4), smooth(0.55, 0.25, rr) * smooth(0.35, 0.6, pnoise(S, 5, seed + 9, 3)) * 0.9)[..., None]   # and drifted into the bowl
                alb = alb * (1 - sn) + srgb2lin(np.array(c['snow'], np.float32)) * sn
            sh = shadow_map(H, 110, wrap=False)
            img = relight(alb, H, nor, None, None, amb=0.42, sh_len=110, sh_str=0.9, spec=0.03, wrap=False, cavity=0.05)
            body = smooth(1.12, 1.04, rr)
            apron = smooth(0.3, 0.62, (rays * 0.55 + fine * 0.35 + 0.3) * smooth(1.62, 1.0, rr) * 1.5) * smooth(1.66, 1.5, rr)
            a = np.clip(np.maximum(body, apron), 0, 1)
            dark = (1 - sh) * 0.6 * smooth(1.66, 1.45, rr)                                                         # shadow thrown past the rim
            at = a + (1 - a) * dark; col = img * (a / np.maximum(at, 1e-4))[..., None]
            save(col, f'crater2-{b}-{v}', q=88, alpha=at)

# ---------------------------------------------------------------- main
def main():
    what = ARGS.get('what', 'mats').split(','); biomes = ARGS.get('biomes', 'hive,ash,frost').split(','); only = ARGS['only'].split(',') if 'only' in ARGS else None
    if 'mats' in what: bake_mats(biomes, only)
    for k in what:
        f = globals().get('bake_' + k)
        if k != 'mats' and f: f(biomes, only)

if __name__ == '__main__': main()
