#!/usr/bin/env python3
"""UNLIT tileable materials for the frost planet's 2.5D ground (assets/painted/t25/m-fr-*.webp), same formats and helpers as mats25.py.

   python3 tools/bake/frost25_fetch.py; python3 tools/bake/mats25_fetch.py     # once: scans into /tmp/t25/src (not in the repo)
   python3 tools/bake/frost25_mats.py [only=snow,wall,...] [src=/tmp/t25/src] [out=assets/painted/t25] [prev=/tmp/t25/fr] [q=90]

   snow    wind-packed crust: sastrugi cut by the wind, glazed scabs, fine ripples        512 units
   powder  deep soft snow: low drifts and ripples across the wind                         512
   ice     old blue ice: fracture sheets, white healed cracks, bubbles, frost bloom       512
   scree   shattered dark rock with snow packed between the stones                        512
   wall    cliff: split dark rock, snow on the ledges, ice run down over it               256  (seen from the side)
   cut     a cut through the snowpack: firn layers, ice lenses, dirty bands, frozen earth 128  (seen from the side)
   blue    glacier ice inside a crevasse: scalloped, banded, deep blue                    256
   melt    a freezing pool: pancake plates and grease ice over black water                256
   Everything is seeded and deterministic."""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mats25 as M
from mats25 import *
UNITS = {'snow': 512, 'powder': 512, 'ice': 512, 'scree': 512, 'wall': 256, 'cut': 128, 'blue': 256, 'melt': 256}
SIDE = ('wall', 'cut'); WIND = 0.25                       # the prevailing wind of the frost world (GK_WIND in js/07k-ground.js)

def emit(name, alb, sx, sy, h):
    os.makedirs(OUT, exist_ok=True); nz = 1 / np.sqrt(1 + sx * sx + sy * sy); h = norm01(h, 0.2, 99.8)
    a8 = (np.clip(lin2srgb(np.clip(alb, 0, 1)), 0, 1) * 255 + 0.5).astype(np.uint8)
    n8 = (np.clip(np.dstack([-sx * nz * 0.5 + 0.5, -sy * nz * 0.5 + 0.5, h]), 0, 1) * 255 + 0.5).astype(np.uint8)
    for a, suf, q in ((a8, '', Q), (n8, '-n', Q + 2)):
        p = os.path.join(OUT, f'm-fr-{name}{suf}.webp'); Image.fromarray(a).save(p, 'WEBP', quality=q, method=6); print('wrote', os.path.basename(p), os.path.getsize(p) // 1024, 'KB', flush=True)
    print(f'  {name}: sRGB mean', a8.reshape(-1, 3).mean(0).round(1), 'normal z %.2f' % nz.mean(), flush=True)
    if PREV: preview(name)

def preview(name):
    os.makedirs(PREV, exist_ok=True); rd = lambda s: np.asarray(Image.open(os.path.join(OUT, f'm-fr-{name}{s}.webp')), F) / 255
    a = rd(''); nn = rd('-n'); xy = nn[..., :2] * 2 - 1; z = np.sqrt(np.clip(1 - (xy ** 2).sum(2), 0, 1)); side = name in SIDE
    L = np.array([SUN[0], -SUN[2], SUN[1]]) if side else SUN; nl = np.clip(xy[..., 0] * L[0] + xy[..., 1] * L[1] + z * L[2], 0, 1); up = -xy[..., 1] if side else z
    c = srgb2lin(a) * (nl[..., None] * np.array([2.2, 2.09, 1.9], F) + (0.4 * (0.5 + 0.5 * up))[..., None] * np.array([0.56, 0.68, 0.92], F))
    c = np.where(c > 0.7, 0.7 + (c - 0.7) / (1 + (c - 0.7) * 1.1), c); c = lin2srgb(np.clip(c, 0, 1)); n = a.shape[0]
    u8 = lambda v: Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)); im = Image.new('RGB', (1500, 750))
    im.paste(u8(np.tile(c, (2, 2, 1))).resize((750, 750), Image.LANCZOS), (0, 0)); im.paste(u8(np.roll(c, (n // 4, n // 4), (0, 1))[:750, :750]), (750, 0)); im.save(os.path.join(PREV, name + '.jpg'), quality=90)

# ---------------------------------------------------------------- noise along the wind
def aniso(n, along, across, seed, ang=WIND, octaves=3, gain=0.55, pct=0.5):
    """periodic noise stretched along the wind: features `along` x `across` px, [0, 1]"""
    fx, fy = freqs(n); c, s = np.cos(ang), np.sin(ang); u = (fx * c + fy * s) * along / n; v = (-fx * s + fy * c) * across / n; r = np.sqrt(u * u + v * v) + 1e-6
    a = (1 + (2 * r) ** 2) ** (0.5 * (np.log2(gain) - 1.2)) * (r < 2 ** octaves) * (1 - np.exp(-(r / 0.3) ** 4)); a[0, 0] = 0
    return norm01(fft.ifft2(white(n, seed) * a, workers=1).real, pct, 100 - pct)
def ripples(n, wave, seed, ang=WIND, spread=0.3, band=0.2):
    """crested ripples across the wind with natural forks: phase and envelope"""
    fx, fy = freqs(n); c, s = np.cos(ang), np.sin(ang); u = fx * c + fy * s; v = -fx * s + fy * c; r = np.sqrt(u * u + v * v) + 1e-6; r0 = n / wave
    z = fft.ifft2(white(n, seed) * np.exp(-((r - r0) / (band * r0)) ** 2 - (np.arctan2(v, u) / spread) ** 2) * (u > 0), workers=1); e = np.abs(z); return np.angle(z), e / e.mean()
def shift(H, px, ang=WIND):
    return ndi.shift(H, (np.sin(ang) * px, np.cos(ang) * px), order=1, mode='grid-wrap')
def warp(f, wx, wy):
    n = f.shape[0]; yy, xx = np.mgrid[0:n, 0:n].astype(F); return ndi.map_coordinates(f, [yy + wy, xx + wx], order=1, mode='grid-wrap')
grain2 = lambda n, seed: norm01(pnoise(n, n / 5, seed, 2, 0.8))

def sastrugi(n, ppu, seed, layers=4):
    """packed snow the wind has cut back in thin sheets: every sheet ends in a ragged scarp facing the wind and tails off behind it (world units)"""
    H = np.zeros((n, n), F); lip = np.zeros((n, n), F)
    for i in range(layers):
        k = 1 - 0.1 * i; f = 0.62 * aniso(n, 300 * k, 82 * k, seed + i * 7, octaves=4) + 0.15 * aniso(n, 110, 44, seed + i * 7 + 1, octaves=2) + 0.05 * pnoise(n, 50, seed + i * 7 + 2, 2)
        d = f - np.percentile(f, 40 + 9 * i); e = smooth(-0.012, 0.045, d); t = 0.5 + 0.5 * pnoise(n, 7, seed + i * 7 + 3, 2); H += e * (0.9 + 0.5 * i / layers) * t * 1.25; lip = np.maximum(lip, np.exp(-(np.maximum(d, 0) / 0.02)) * e * t)
    return H, lip

# ---------------------------------------------------------------- ground
def bake_snow():
    n = 2048; ppu = n / 512; H, lip = sastrugi(n, ppu, 201); s = tile(scan('snow_02', 1024, 0.8, flat=1), n, 208, 6)
    broad = aniso(n, 900, 380, 209, octaves=2); ph, env = ripples(n, 26, 210); rip = (0.5 + 0.5 * np.sin(ph + 0.5 * np.sin(ph))) * np.clip(env, 0, 1.4); rk = smooth(0.45, 0.75, pnoise(n, 6, 211, 3))
    pit = smooth(0.62, 0.85, pnoise(n, 150, 212, 2)) * smooth(0.4, 0.7, pnoise(n, 8, 213, 3)); g = grain2(n, 214)
    Hs = blur(H, 1.6) + broad * 4 + rip * rk * 0.5 - pit * 0.35; gx, gy = slope(Hs, ppu); fx, fy = slope(g * 0.14, ppu)
    glaze = smooth(0.62, 0.7, aniso(n, 260, 110, 215, octaves=4)) * (1 - smooth(0.05, 0.4, lip))                                    # scoured scabs of harder, greyer crust
    a = np.ones((n, n, 3), F) * col(188, 195, 206); a = a * (0.93 + 0.1 * norm01(Hs, 1, 99) + 0.05 * g)[..., None]
    a = mix(a, a * np.array([0.80, 0.885, 0.96], F), glaze * 0.85); a = a * (1 - 0.1 * pit + 0.1 * lip)[..., None]
    dirt = smooth(0.68, 0.95, aniso(n, 500, 60, 216, octaves=5)) * smooth(0.55, 0.3, norm01(H)); a = mix(a, a * np.array([0.72, 0.71, 0.72], F), dirt * 0.5)          # rock dust blown into the hollows
    emit('snow', fit(a, (160, 167, 179)), gx * 0.9 + fx * (1 - glaze) + s['sx'] * 0.25, gy * 0.9 + fy * (1 - glaze) + s['sy'] * 0.25, norm01(H) * 0.7 + 0.2 * rip * rk + 0.1 * g)

def bake_powder():
    n = 2048; ppu = n / 512; s = tile(scan('snow_02', 1024, 0.8, flat=1), n, 221, 6); d = 0.7 * aniso(n, 700, 420, 222, octaves=2) + 0.3 * aniso(n, 240, 200, 223, octaves=2)
    wx = (pnoise(n, 3, 228, 2) - 0.5) * 220; wy = (pnoise(n, 3, 229, 2) - 0.5) * 220; ph, env = ripples(n, 40, 224, spread=0.24, band=0.16); z = env * np.exp(1j * ph); z = warp(z.real, wx, wy) + 1j * warp(z.imag, wx, wy); ph = np.angle(z)
    rip = (0.5 + 0.5 * np.sin(ph + 0.6 * np.sin(ph))) * np.clip(np.abs(z), 0, 1.3); k = smooth(0.35, 0.7, 0.6 * d + 0.4 * pnoise(n, 5, 225, 3)); g = grain2(n, 226); lump = pnoise(n, 40, 227, 3)
    H = d * 9 + blur(rip, 1.5) * 0.75 * k + lump * 0.8 + g * 0.1; gx, gy = slope(H, ppu)
    a = np.ones((n, n, 3), F) * col(201, 208, 219) * (0.92 + 0.08 * d + 0.05 * rip * k + 0.05 * g)[..., None]
    emit('powder', fit(a, (168, 175, 187)), gx + s['sx'] * 0.3, gy + s['sy'] * 0.3, 0.6 * d + 0.3 * rip * k + 0.1 * g)

def cracks(n, cells, seed, wpx, wob=0.5):
    """fracture lines: a warped Voronoi net of which only stretches opened; 0..1 and the distance in px"""
    e, rnd, bx, by = voro(n, cells, seed, wob); e = e + (pnoise(n, 70, seed + 5, 3) - 0.5) * 2.5; open_ = smooth(0.35, 0.62, pnoise(n, cells * 0.8, seed + 6, 3)); return np.exp(-np.maximum(e, 0) / wpx) * open_, e, rnd, open_

def bake_ice():
    n = 2048; ppu = n / 512; c1, e1, r1, o1 = cracks(n, 5, 231, 2.4, 0.7); c2, e2, r2, o2 = cracks(n, 13, 233, 1.3, 0.8); c3, e3, _, o3 = cracks(n, 34, 235, 0.9, 0.9)
    deep = 0.6 * pnoise(n, 5, 236, 5) + 0.4 * aniso(n, 420, 130, 237, octaves=4); cloud = smooth(0.4, 0.8, pnoise(n, 9, 238, 5)); milk = smooth(0.25, 0.8, warp(pnoise(n, 22, 239, 5), (deep - 0.5) * 90, (deep - 0.5) * -70))
    base = mix(np.broadcast_to(col(44, 84, 104), (n, n, 3)), np.broadcast_to(col(112, 156, 174), (n, n, 3)), smooth(0.2, 0.85, deep)); base = base * (0.9 + 0.2 * r1)[..., None]
    # healed cracks go down into the ice as white sheets: a bright line and a paler veil on one side of it, fading with depth
    veil = np.exp(-np.maximum(e1, 0) / 34) * smooth(0.35, 0.75, r1) * o1; v2 = np.exp(-np.maximum(e2, 0) / 12) * smooth(0.5, 0.9, r2) * o2
    a = mix(base, np.broadcast_to(col(168, 196, 206), base.shape), np.clip(veil * 0.5 + v2 * 0.35 + milk * 0.16, 0, 1)); a = mix(a, np.broadcast_to(col(214, 226, 230), base.shape), np.clip(c1 * 0.85 + c2 * 0.6 + c3 * 0.3 * cloud, 0, 1))
    r = np.random.default_rng(241); bub = np.zeros((n, n), F); m = 5200; bx, by = r.integers(0, n, m), r.integers(0, n, m); keep = smooth(0.5, 0.75, pnoise(n, 12, 242, 3))[by, bx] > r.random(m); bub[by[keep], bx[keep]] = r.random(keep.sum()) ** 2 + 0.2
    b = ndi.gaussian_filter(bub, 1.7, mode='wrap') * 18 + ndi.gaussian_filter(bub * (bub > 0.8), 4, mode='wrap') * 60; b = np.clip(b, 0, 1); a = mix(a, np.broadcast_to(col(190, 212, 220), base.shape), b * 0.55)   # strings of trapped air
    bloom = smooth(0.6, 0.86, 0.5 * aniso(n, 420, 90, 243, octaves=5) + 0.5 * pnoise(n, 26, 244, 4)); g = grain2(n, 245); a = mix(a, np.broadcast_to(col(178, 192, 204), base.shape) * (0.9 + 0.2 * g)[..., None], bloom * 0.75)      # frost and blown snow stuck to it
    H = blur(pnoise(n, 26, 246, 3), 3) * 1.1 - c1 * 0.9 - c2 * 0.4 + bloom * 0.7 + (r1 - 0.5) * 1.0; gx, gy = slope(blur(H, 0.9), ppu); fx, fy = slope(g * 0.12 * bloom, ppu)
    emit('ice', fit(a, (106, 142, 158)), np.clip(gx + fx, -1.4, 1.4), np.clip(gy + fy, -1.4, 1.4), 0.25 + 0.75 * bloom - 0.4 * c1)

def bake_scree():
    n = 2048; ppu = n / 512; s = tile(scan('rocks_ground_01', 1024, 1.0, flat=0.7), n, 251, 6, hk=1.6); t = tile(scan('rock_ground', 1024, 1.0), n, 252, 6); h = norm01(highpass(s['h'], 45, 0.1))
    a = grade(s['alb'], (78, 84, 94), 0.22, 0.95) * (0.55 + 0.45 * s['ao'])[..., None] * (0.65 + 0.35 * cavity(h, 7, 3.5))[..., None]
    # snow fills the gaps to a level that drifts across the tile, and lies in the lee of every stone
    lv = 0.36 + 0.26 * (aniso(n, 380, 150, 253, octaves=3) - 0.5) + 0.05 * (pnoise(n, 60, 254, 3) - 0.5); lee = blur(shift(h, 9), 2.5); sn = smooth(-0.03, 0.05, lv + 0.2 * (lee - 0.45) - blur(h, 1.2)); top = smooth(0.62, 0.85, h) * smooth(0.5, 0.8, pnoise(n, 16, 255, 4)) * 0.75
    g = grain2(n, 256); snow = np.ones((n, n, 3), F) * col(166, 173, 185) * (0.86 + 0.16 * g)[..., None] * (0.82 + 0.25 * smooth(0, 0.2, lv + 0.2 * (lee - 0.45) - h))[..., None]
    a = mix(a, snow, np.clip(sn + top * (1 - sn), 0, 1)); lvl = blur(np.maximum(h, lv), 3) * 5; gx, gy = slope(lvl, ppu)
    emit('scree', fit(a, (112, 119, 130)), mix(s['sx'], gx, sn) , mix(s['sy'], gy, sn), np.maximum(h, lv * sn))

# ---------------------------------------------------------------- faces
def bake_wall():
    """split, bedded rock; snow on everything that faces up; clear ice poured over the lips and hanging in curtains"""
    n = 2048; ppu = n / 256; s = scan('cliff_side', n, 1.0, flat=0.9); b = scan('marble_cliff_01', n, 0.9, flat=0.8); g = tile(scan('seaside_rock', 1024, 0.9, flat=1), n, 261, 6); yy = np.mgrid[0:n, 0:n][0].astype(F) / n
    w = smooth(0.4, 0.6, pnoise(n, 5, 262, 4) + 0.3 * (b['h'] - s['h'])); hs = highpass(s['h'], 160, 0.25); hb = highpass(b['h'], 160, 0.25); hh = norm01(mix(hs, hb, w))
    r = np.random.default_rng(263); m = 9; cut = np.sort((np.arange(m) + r.random(m) * 0.75) / m); v = np.mod(yy + (pnoise(n, 3, 264, 4) - 0.5) * 0.1 + (pnoise(n, 20, 265, 3) - 0.5) * 0.02, 1); out = np.zeros((n, n), F); proj = r.random(m).astype(F); idx = np.zeros((n, n), int); ed = np.full((n, n), 9, F)
    for c in cut: idx += v > c; d = np.mod(v - c + 0.5, 1) - 0.5; ed = np.where(np.abs(d) < np.abs(ed), d, ed)
    idx = np.mod(idx, m); out = proj[idx]; colj = np.random.default_rng(266).random((m, 14)).astype(F); xx = np.mgrid[0:n, 0:n][1].astype(F) / n; xw = np.mod(xx * 14 + (pnoise(n, 10, 267, 3) - 0.5) * 1.6 + proj[idx] * 14, 14); blk = colj[idx, np.floor(xw).astype(int) % 14]; je = np.minimum(xw % 1, 1 - xw % 1)
    bed = blur(out * 6 + blk * 4.5 - 2.2 * np.exp(-je / 0.03) - 1.6 * np.exp(-np.abs(ed) * n / ppu / 0.7), 2.2); gx, gy = slope(bed, ppu)
    sx = mix(s['sx'], b['sx'], w) + g['sx'] * 0.8 + np.clip(gx, -1.8, 1.8) * 0.8; sy = mix(s['sy'], b['sy'], w) + g['sy'] * 0.8 + np.clip(gy, -1.8, 1.8) * 0.8
    a = mix(grade(s['alb'], (76, 82, 92), 0.1, 0.75), grade(b['alb'], (84, 89, 98), 0.1, 0.75), w) * (lum(g['alb']) / lum(g['alb']).mean())[..., None] ** 0.6; a = a * (0.5 + 0.5 * mix(s['ao'], b['ao'], w))[..., None] * (0.62 + 0.38 * cavity(norm01(bed), 12, 4))[..., None]
    streak = norm01(ndi.gaussian_filter(pnoise(n, 60, 268, 2), (110, 3), mode='wrap')); a = a * (0.8 + 0.36 * streak)[..., None]
    # ice: columns that hang from the beds, thick at the top and dripping out below, and a thin glaze between them
    drip = norm01(ndi.gaussian_filter(np.random.default_rng(269).standard_normal((n, n)).astype(F), (90, 9), mode='wrap')) * 0.6 + norm01(ndi.gaussian_filter(np.random.default_rng(270).standard_normal((n, n)).astype(F), (130, 30), mode='wrap')) * 0.4
    where = smooth(0.42, 0.72, norm01(ndi.gaussian_filter(np.random.default_rng(271).standard_normal((n, n)).astype(F), (150, 70), mode='wrap'))); th = 0.8 * drip + 0.75 * where - 0.88 + 0.35 * (blur(out, 14) - 0.5) + 0.12 * (pnoise(n, 40, 277, 4) - 0.5) - 0.25 * (hh - 0.5); ice = smooth(0.0, 0.09, th); body = np.clip(th, 0, 0.5)
    ih = np.sqrt(body) * 9 + 1.0 * norm01(ndi.gaussian_filter(pnoise(n, 90, 272, 2), (10, 2), mode='wrap')) * ice + pnoise(n, 22, 278, 4) * 1.6 * ice; ix, iy = slope(blur(ih, 1.6), ppu); ix = np.clip(ix, -2, 2); iy = np.clip(iy, -1.4, 1.4)
    ca = mix(np.broadcast_to(col(92, 122, 140), a.shape), np.broadcast_to(col(166, 184, 196), a.shape), np.clip(smooth(0.02, 0.4, body) * 0.75 + 0.4 * (pnoise(n, 30, 273, 4) - 0.5), 0, 1)); a = mix(a, mix(a * np.array([0.8, 0.95, 1.05], F), ca, 0.78), ice)
    sx = mix(sx, ix, ice); sy = mix(sy, iy, ice)
    # snow on what faces up, thick on the big shelves
    shelf = smooth(0.25, 1.0, -blur(sy, 2.5)) * (0.5 + 0.5 * pnoise(n, 24, 274, 3)); cap = np.zeros((n, n), F)
    for c, p0 in zip(cut, proj): d = np.mod(v - c + 0.5, 1) - 0.5; cap = np.maximum(cap, smooth(0.0, -0.003, d) * smooth(-0.02 - 0.03 * p0, -0.004, d) * smooth(0.4, 0.62, pnoise(n, 9, 275 + int(p0 * 50), 3)))
    sn = np.clip(np.maximum(shelf * 0.85 * (1 - 0.6 * ice), cap), 0, 1); gr = grain2(n, 276); a = mix(a, np.ones((n, n, 3), F) * col(168, 176, 188) * (0.88 + 0.2 * gr)[..., None], sn); cx, cy = slope(blur(cap, 5) * 3.5, ppu); sx = mix(sx, cx, sn * 0.8); sy = mix(sy, cy - 0.25, sn * 0.8)
    emit('wall', fit(a, (104, 114, 126)), sx, sy, norm01(norm01(bed) * 0.45 + 0.4 * hh + 0.25 * sn + 0.2 * ice))

def bake_cut():
    n = 1024; ppu = n / 128; s = scan('rocks_ground_08', n, 1.1, flat=0.8); yy = np.mgrid[0:n, 0:n][0].astype(F) / n; r = np.random.default_rng(281); m = 13; cut = np.sort((np.arange(m) + r.random(m) * 0.8) / m); v = np.mod(yy + (pnoise(n, 3, 282, 4) - 0.5) * 0.06, 1); idx = np.zeros((n, n), int); ed = np.full((n, n), 9, F)
    for c in cut: idx += v > c; d = np.mod(v - c + 0.5, 1) - 0.5; ed = np.where(np.abs(d) < np.abs(ed), d, ed)
    idx = np.mod(idx, m); q = r.random((3, m)).astype(F); tone = blur(0.78 + 0.34 * q[0][idx], 1.5); out = blur(q[1][idx], 4); lens = blur((q[2][idx] > 0.72).astype(F), 2) * smooth(0.35, 0.6, aniso(n, 300, 40, 283, 0.0)); dirty = blur(((q[2][idx] < 0.2)).astype(F), 3) * smooth(0.3, 0.7, pnoise(n, 8, 284, 4)); g = grain2(n, 285)
    a = np.ones((n, n, 3), F) * col(168, 180, 196) * (tone * (0.9 + 0.2 * g))[..., None]; a = mix(a, np.broadcast_to(col(96, 142, 168), a.shape), lens * 0.8); a = mix(a, grade(s['alb'], (92, 92, 96), 0.3, 0.8), dirty * 0.75)
    chip = norm01(highpass(pnoise(n, 26, 286, 5), 30, 0)); H = out * 2.0 + blur(chip, 2) * 0.8 - 0.7 * np.exp(-np.abs(ed) * 128 / 0.5) + pnoise(n, 6, 287, 2) * 2 - lens * 0.4; gx, gy = slope(blur(H, 1.0), ppu); hs = s['sx'] * dirty, s['sy'] * dirty
    a = a * (0.72 + 0.28 * cavity(norm01(H), 7, 4))[..., None]
    emit('cut', fit(a, (146, 158, 174)), gx + hs[0], gy + hs[1], H)

def bake_blue():
    n = 1024; ppu = n / 256; e, rnd, bx, by = voro(n, 9, 291, 0.6); q = np.minimum(1, e / 30); b = aniso(n, 420, 110, 293, 0.5, octaves=5); c, e1, _, _ = cracks(n, 6, 294, 1.8, 0.7); H = (1 - q) ** 2 * 3.0 + b * 1.2 - c * 0.8; gx, gy = slope(blur(H, 2.0), ppu)
    t = np.clip(0.55 * b + 0.3 * (1 - q) + 0.25 * pnoise(n, 7, 295, 4), 0, 1); ramp = np.array([[10, 28, 44], [24, 62, 88], [58, 112, 138], [140, 180, 196]], F); k = np.array([0.1, 0.4, 0.7, 1.0]); a = srgb2lin(np.dstack([np.interp(t, k, ramp[:, i]) for i in range(3)]).astype(F) / 255); a = mix(a, np.broadcast_to(col(200, 224, 232), a.shape), c * 0.7)
    emit('blue', a, gx, gy, H)

def bake_melt():
    """pans of new ice with raised, ground-up rims, frozen together in places, black water in the leads"""
    n = 1024; ppu = n / 256; e, rnd, bx, by = voro(n, 6, 301, 0.42); ragged = (pnoise(n, 34, 302, 4) - 0.5) * 12; wide = 3 + 20 * smooth(0.45, 0.9, pnoise(n, 4, 303, 3)); d = e + ragged - wide; pan = smooth(-1.2, 1.8, d); rim = np.exp(-np.abs(d - 5) / 4.5) * pan; e2, r2, _, _ = voro(n, 17, 304, 0.5); d2 = e2 + (pnoise(n, 60, 305, 3) - 0.5) * 6 - 4 - 6 * pnoise(n, 7, 306, 3); small = smooth(-1, 1.5, d2) * (1 - smooth(-5, -1, d)) * smooth(0.45, 0.55, r2)
    g = grain2(n, 307); fl = aniso(n, 300, 24, 308, 0.9, octaves=4); water = mix(np.broadcast_to(col(8, 26, 38), (n, n, 3)), np.broadcast_to(col(36, 74, 92), (n, n, 3)), smooth(0.55, 0.9, fl) * 0.6)      # grease ice drawn out by the wind
    ck, _, _, _ = cracks(n, 9, 309, 1.0, 0.8); tone = (0.75 + 0.35 * rnd + 0.12 * (pnoise(n, 24, 310, 4) - 0.5))[..., None]; sheet = mix(np.broadcast_to(col(92, 136, 156), (n, n, 3)), np.broadcast_to(col(160, 184, 198), (n, n, 3)), smooth(0.2, 0.9, 0.5 * rnd + 0.5 * pnoise(n, 10, 311, 4))) * tone
    a = mix(water, sheet, pan); a = mix(a, np.broadcast_to(col(204, 214, 222), a.shape) * (0.85 + 0.2 * g)[..., None], np.clip(rim * 0.85 + small * 0.55 + ck * pan * 0.5, 0, 1)); H = pan * 1.6 + rim * 1.8 + small * 0.9 + pnoise(n, 30, 312, 3) * 0.5 * pan + 0.1 * g * rim; gx, gy = slope(blur(H, 0.9), ppu)
    emit('melt', a, np.clip(gx, -2, 2), np.clip(gy, -2, 2), H)

TAU = 2 * np.pi
if __name__ == '__main__':
    for k in ARGS.get('only', ','.join(UNITS)).split(','): print(k, flush=True); globals()['bake_' + k]()
