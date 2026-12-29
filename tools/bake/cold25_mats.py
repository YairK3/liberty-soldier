#!/usr/bin/env python3
"""The big shapes and the newer materials of the frost and hive grounds in 2.5D (docs/aaa/coldground.md). Same helpers and files as mats25.py.

   python3 tools/bake/mats25_fetch.py; python3 tools/bake/frost25_fetch.py             # once: CC0 scans into /tmp/t25/src
   python3 tools/bake/cold25_mats.py [only=dunes,ice,dust,soil,clay,slab] [src=...] [out=assets/painted/t25] [prev=dir]

   fr-dunes  R, G = slope of the snow dunes and sastrugi (0.5 = level, x right, y down), B = how much sun reaches the spot   1600 units
   hv-dust   the same for the dust plains of the hive planet                                                               1400 units
   m-fr-ice  black glare ice: cracks at three depths, stacks of bubbles, frost flowers                                       640 units
   m-hv-soil ochre dust, m-hv-clay curled mud tiles, m-hv-slab banded sandstone pavement                               512 / 420 / 640
   The dunes' own shadows are baked in, which is right because the 2.5D sun never moves (V25.SUN)."""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mats25 as M
import frost25_mats as FR
from mats25 import *
SUNV = np.array([-0.5, 0.3, 0.81], F); SUNV /= np.linalg.norm(SUNV); WIND = FR.WIND

def march(H, ppu, elev, soft=0.35, reach=90):
    """share of the sun each spot gets, with the sun at `elev` (rise per unit of ground)"""
    n = H.shape[0]; dx, dy = SUNV[0], SUNV[1]; l = np.hypot(dx, dy); dx /= l; dy /= l; lit = np.ones((n, n), F); t = 1.0 / ppu
    while t < reach: lit = np.minimum(lit, 1 - np.clip((ndi.shift(H, (-dy * t * ppu, -dx * t * ppu), order=1, mode='grid-wrap') - H - elev * t) / (soft + t * 0.05), 0, 1)); t = t * 1.17 + 0.5 / ppu
    return lit
def sheet(name, sx, sy, lit, scale):
    a = np.clip(np.dstack([sx * scale + 0.5, sy * scale + 0.5, lit]), 0, 1); p = os.path.join(M.OUT, name + '.webp'); Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(p, 'WEBP', quality=93, method=6); print('wrote', name, os.path.getsize(p) // 1024, 'KB', flush=True)
    if M.PREV:
        z = 1 / np.sqrt(1 + sx * sx + sy * sy); nl = np.clip((-sx * SUNV[0] - sy * SUNV[1] + SUNV[2]) * z, 0, 1) * lit; c = np.ones(sx.shape + (3,), F) * 0.45; c = c * (nl[..., None] * np.array([2.0, 1.86, 1.62], F) + 0.42 * np.array([0.5, 0.68, 1.0], F)); os.makedirs(M.PREV, exist_ok=True)
        u8 = Image.fromarray((np.clip(lin2srgb(np.clip(c, 0, 1)), 0, 1) * 255).astype(np.uint8)); n = sx.shape[0]; im = Image.new('RGB', (1800, 900)); im.paste(u8.resize((900, 900), Image.LANCZOS), (0, 0)); im.paste(u8.crop((n // 4, n // 4, n // 4 + 900, n // 4 + 900)) if n > 1200 else u8.resize((1800, 1800)).crop((0, 0, 900, 900)), (900, 0)); im.save(os.path.join(M.PREV, name + '.jpg'), quality=90)
def crest(ph, up=0.72):
    """height of a dune along its phase: a long climb with the wind, a sharp crest, a short slip face"""
    u = np.mod(ph / (2 * np.pi), 1); v = np.clip((u - up) / (1 - up), 0, 1); return np.where(u < up, np.clip(u / up, 0, 1) ** 1.7, (1 - v) ** 1.6)
def dunes(n, ppu, wave, seed, spread, band, warp_px, amp):
    ph, env = FR.ripples(n, wave * ppu, seed, spread=spread, band=band); z = env * np.exp(1j * ph); wx = (pnoise(n, 6, seed + 1, 2) - 0.5) * warp_px; wy = (pnoise(n, 6, seed + 2, 2) - 0.5) * warp_px
    z = FR.warp(z.real.astype(F), wx, wy) + 1j * FR.warp(z.imag.astype(F), wx, wy); e = np.clip(np.abs(z), 0, 1.5); return crest(np.angle(z)) * e * amp, e

def bake_dunes():
    n = 2048; ppu = n / 1600; where = smooth(0.34, 0.66, pnoise(n, 4, 401, 3))
    big, e = dunes(n, ppu, 190, 402, 0.42, 0.3, 120, 17); mid, _ = dunes(n, ppu, 58, 404, 0.4, 0.3, 50, 4.2)
    H = big * (0.35 + 0.65 * where) + mid * (1 - 0.55 * where) * smooth(0.25, 0.6, pnoise(n, 9, 406, 3)) + 5 * pnoise(n, 5, 407, 2)
    # sastrugi: thin sheets cut back by the wind, ragged on the side the wind comes from
    for i in range(3):
        f = 0.72 * FR.aniso(n, 210, 34, 410 + i * 5, octaves=4) + 0.28 * FR.aniso(n, 70, 16, 411 + i * 5, octaves=3); d = f - np.percentile(f, 52 + 12 * i); H = H + smooth(-0.004, 0.03, d) * np.exp(-np.maximum(d, 0) * 9) * 1.5 * smooth(0.2, 0.6, pnoise(n, 8, 412 + i * 5, 3)) * (1 - 0.6 * where)
    H = blur(H, 0.7); gx, gy = slope(H, ppu); lit = march(H, ppu, 0.5, 1.4, 80); print('  slope p99 %.2f' % np.percentile(np.hypot(gx, gy), 99), 'shade %.2f' % (1 - lit.mean())); sheet('fr-dunes', np.clip(gx, -1, 1), np.clip(gy, -1, 1), 1 - (1 - blur(lit, 1.0)) * (0.8 + 0.2 * norm01(-FR.shift(H, 14))), 0.5)

def bake_dust():
    n = 1024; ppu = n / 1400; big, e = dunes(n, ppu, 240, 502, 0.45, 0.3, 90, 12); H = big * smooth(0.25, 0.7, pnoise(n, 4, 501, 3)) + 7 * pnoise(n, 6, 503, 3)
    mid, _ = dunes(n, ppu, 74, 505, 0.4, 0.28, 40, 2.6); H = blur(H + mid * smooth(0.3, 0.65, pnoise(n, 6, 506, 3)), 1.6); gx, gy = slope(H, ppu); lit = march(H, ppu, 0.45, 0.8, 80); sheet('hv-dust', np.clip(gx, -1, 1), np.clip(gy, -1, 1), blur(lit, 0.6), 0.5)

def frost_flowers(n, seed, count):
    """rosettes of frost feathers, in clusters: (cover, height)"""
    r = np.random.default_rng(seed); out = np.zeros((n, n), F); dens = pnoise(n, 7, seed + 1, 3); k = 0
    for _ in range(count * 14):
        if k >= count: break
        x, y = r.integers(0, n, 2)
        if r.random() > smooth(0.66, 0.86, dens[y, x]): continue
        k += 1; R = int(4 + 9 * r.random() ** 2); yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(F); v = np.zeros((2 * R + 1, 2 * R + 1), F)
        for _ in range(r.integers(9, 16)):                                                                          # one feather: a tapering blade, no two the same length
            t = r.random() * 6.283; L = R * (0.45 + 0.55 * r.random()); u = xx * np.cos(t) + yy * np.sin(t); w = np.abs(yy * np.cos(t) - xx * np.sin(t)); v = np.maximum(v, smooth(1.5, 0.2, w / np.maximum(0.25 + 0.9 * (1 - u / L), 0.05)) * (u > -0.5) * (u < L) * (0.5 + 0.5 * r.random()))
        iy = (y + np.arange(-R, R + 1)) % n; ix = (x + np.arange(-R, R + 1)) % n; g = np.ix_(iy, ix); out[g] = np.maximum(out[g], v)
    return out

def bake_ice():
    """seen from above: near black, and everything that is white in it hangs at some depth. The deeper, the bluer, softer and further up the picture (the camera looks north)"""
    n = 2048; ppu = n / 640; c1, e1, r1, o1 = FR.cracks(n, 4, 231, 0.9, 0.22); c2, e2, r2, o2 = FR.cracks(n, 9, 233, 0.7, 0.25); c3, e3, _, o3 = FR.cracks(n, 30, 235, 0.6, 0.4); d1, f1, q1, p1 = FR.cracks(n, 5, 431, 3, 0.25); d2_, f2, q2, p2 = FR.cracks(n, 8, 433, 4, 0.3)
    deep = 0.55 * pnoise(n, 4, 236, 5) + 0.45 * FR.aniso(n, 520, 150, 237, octaves=4); milk = smooth(0.42, 0.95, FR.warp(pnoise(n, 14, 239, 5), (deep - 0.5) * 120, (deep - 0.5) * -90))
    a = mix(np.broadcast_to(col(7, 21, 31), (n, n, 3)), np.broadcast_to(col(26, 58, 76), (n, n, 3)), smooth(0.35, 0.95, deep)); a = mix(a, np.broadcast_to(col(58, 104, 122), a.shape), milk * 0.35)
    a = mix(a, np.broadcast_to(col(48, 112, 128), a.shape), np.clip(blur(d2_, 3) * 1.1 + 0.35 * np.exp(-np.maximum(f2, 0) / 40) * p2 * smooth(0.4, 0.8, q2), 0, 1) * 0.36)                                # the deepest cracks, blurred
    # a crack is a sheet going down and away: on the picture a pale veil hangs below its line on one side
    down = lambda c, k: np.max([np.roll(c, (-j, int(j * 0.35)), (0, 1)) * (1 - j / k) for j in range(0, k, 2)], 0)
    a = mix(a, np.broadcast_to(col(96, 158, 170), a.shape), np.clip(blur(down(d1, 44), 1.6), 0, 1) * 0.42); v1 = blur(down(c1, 30), 1.2); a = mix(a, np.broadcast_to(col(128, 184, 194), a.shape), np.clip(v1, 0, 1) * 0.5 * smooth(0.2, 0.7, r1)); v2 = blur(down(c2, 13), 0.8); a = mix(a, np.broadcast_to(col(110, 166, 178), a.shape), np.clip(v2, 0, 1) * 0.45)
    r = np.random.default_rng(241); dens = pnoise(n, 9, 242, 3); im = np.zeros((n, n), F); im2 = np.zeros((n, n), F)                                                         # bubbles frozen in on their way up: stacks of pale discs
    for _ in range(1500):
        x, y = r.integers(0, n, 2)
        if r.random() > smooth(0.6, 0.85, dens[y, x]): continue
        R = 1.5 + 5.5 * r.random() ** 2.2
        for j in range(r.integers(2, 6)):
            q = R * (0.75 + 0.5 * r.random()); s = int(q + 2); yy, xx = np.mgrid[-s:s + 1, -s:s + 1].astype(F); d = np.hypot(xx, yy * 1.12); ring = smooth(q + 0.8, q - 0.6, d) * (0.45 + 0.55 * smooth(q * 0.45, q, d)); g = np.ix_((y - j * int(5 + R) + np.arange(-s, s + 1)) % n, (x + j * 2 + np.arange(-s, s + 1)) % n); T = im if j == 0 else im2; T[g] = np.maximum(T[g], ring * (1 - 0.17 * j))
    a = mix(a, np.broadcast_to(col(104, 164, 176), a.shape), blur(im2, 1.1) * 0.6); a = mix(a, np.broadcast_to(col(196, 220, 226), a.shape), im * 0.75)
    a = mix(a, np.broadcast_to(col(222, 234, 238), a.shape), np.clip(c1 * 0.8 + c2 * 0.5 + c3 * 0.2 * smooth(0.5, 0.8, milk), 0, 1))
    fl = frost_flowers(n, 451, 520); bloom = smooth(0.74, 0.95, 0.55 * FR.aniso(n, 420, 60, 243, octaves=5) + 0.45 * pnoise(n, 30, 244, 4)); g = FR.grain2(n, 245); a = mix(a, np.broadcast_to(col(176, 194, 206), a.shape) * (0.85 + 0.25 * g)[..., None], bloom * 0.5); a = mix(a, np.broadcast_to(col(224, 232, 238), a.shape), np.clip(fl * 1.15, 0, 1))
    H = blur(pnoise(n, 12, 246, 3), 3) * 1.0 - c1 * 0.8 - c2 * 0.35 + bloom * 0.4 + fl * 2.2; gx, gy = slope(blur(H, 0.8), ppu); FR.OUT = M.OUT; FR.PREV = M.PREV; FR.emit('ice', a, np.clip(gx, -1.4, 1.4), np.clip(gy, -1.4, 1.4), np.clip(0.3 + 0.7 * fl + 0.3 * bloom - 0.3 * c1, 0, 1))

M.UNITS.update({'hv-soil': 512, 'hv-clay': 420, 'hv-slab': 640})
def drift(n, cells, seed, k): return (1 - k / 2 + k * pnoise(n, cells, seed, 4))[..., None]
def bake_soil():
    """ochre dust over hard ground: quiet, so that whatever moves on it is seen. Wind ripples, thin crust, few stones"""
    n = 2048; ppu = n / 512; s = tile(scan('dry_ground_01', 1024, 0.8, flat=0.9), n, 611, 6); b = tile(scan('red_laterite_soil_stones', 1024, 0.9, flat=0.9), n, 612, 6); h = norm01(highpass(s['h'], 40, 0)); hb = norm01(highpass(b['h'], 40, 0))
    ph, env = FR.ripples(n, 30, 613, spread=0.35, band=0.22); rip = crest(ph, 0.66) * np.clip(env, 0, 1.4) * smooth(0.35, 0.7, pnoise(n, 5, 614, 3)); w = smooth(0.62, 0.74, hb) * smooth(0.55, 0.8, pnoise(n, 7, 615, 4)); g = FR.grain2(n, 616)
    a = np.ones((n, n, 3), F) * col(178, 136, 88) * (0.86 + 0.16 * rip + 0.16 * g + 0.10 * h)[..., None]; a = mix(a, a * np.array([0.84, 0.76, 0.68], F), smooth(0.45, 0.85, pnoise(n, 7, 617, 5))); a = mix(a, grade(b['alb'], (138, 92, 62), 0.3, 0.8), w * 0.8)
    H = blur(rip, 1.2) * 0.9 + 0.2 * g + 1.2 * pnoise(n, 12, 618, 3); gx, gy = slope(H, ppu); k = 0.35 * (1 - w); emit('hv-soil', fit(a, (164, 121, 78)), gx + s['sx'] * k + b['sx'] * w * 0.8, gy + s['sy'] * k + b['sy'] * w * 0.8, norm01(0.55 * rip + 0.35 * h * (1 - w) + 0.7 * hb * w + 0.1 * g))

def bake_clay():
    """a dried lake bed: tiles of dark red mud, each curled up at its rim, darker damp earth in the gaps"""
    n = 2048; ppu = n / 420; e, rnd, bx, by = voro(n, 21, 621, 1.0); e = e + (pnoise(n, 70, 622, 3) - 0.5) * 7; e2, rn2, _, _ = voro(n, 7, 623, 0.8); e = np.minimum(e, e2 + (pnoise(n, 40, 624, 3) - 0.5) * 8 - 4)
    dry = smooth(0.3, 0.7, pnoise(n, 5, 625, 4)); gap = 2 + 7 * dry; d = e - gap; tile_ = smooth(-1.0, 1.6, d); s = tile(scan('red_mud_stones', 1024, 0.8, flat=1), n, 626, 6); f = tile(scan('dry_ground_01', 1024, 0.8, flat=1), n, 627, 5)
    curl = np.exp(-np.maximum(d, 0) / 13) * (0.5 + 1.0 * dry) * (0.5 + rnd); H = tile_ * (1.6 + 1.3 * curl * 1.6 + 0.9 * (rnd - 0.5)); gx, gy = slope(blur(H, 1.1), ppu); lit = march(blur(H, 0.8), ppu, 0.8, 0.3, 14)
    a = grade(f['alb'], (134, 66, 45), 0.12, 0.7) * (0.72 + 0.56 * rnd)[..., None]; a = mix(a, a * np.array([1.30, 1.22, 1.12], F), np.clip(curl, 0, 1) * 0.55); a = mix(grade(s['alb'], (62, 34, 26), 0.2, 0.9) * 0.7, a, tile_); a = a * (0.55 + 0.45 * lit)[..., None] * drift(n, 4, 628, 0.35)
    emit('hv-clay', fit(a, (116, 58, 42)), gx * 0.85 + f['sx'] * 0.35 * tile_, gy * 0.85 + f['sy'] * 0.35 * tile_, norm01(H, 1, 99))

def bake_slab():
    """bare sandstone worn flat: the beds come up at a slant and end one after the other in low steps, with bands of colour, joints and dust in the hollows"""
    n = 2048; ppu = n / 640; k = 9; s = scan('rock_pitted_mossy', n, 0.7, flat=1); g = tile(scan('seaside_rock', 1024, 0.7, flat=1), n, 632, 6); yy, xx = np.mgrid[0:n, 0:n].astype(F) / n
    t = xx * 1 + yy * 2 + (pnoise(n, 3, 633, 2) - 0.5) * 0.38 + (pnoise(n, 24, 634, 3) - 0.5) * 0.022; v = np.mod(t * k / 3 * 3, k * 1.0); i = np.floor(v).astype(int) % k; u = v - np.floor(v); r = np.random.default_rng(635); hgt = r.random(k).astype(F); tone = r.random((k, 3)).astype(F)
    step = (1 - u) * 2.0 * (0.5 + hgt[i]); edge = np.exp(-(1 - u) / 0.05); bx_, br, _, _ = voro(n, 9, 636, 0.3); joint = np.exp(-np.maximum(bx_ + (pnoise(n, 60, 637, 3) - 0.5) * 5, 0) / 2.2) * smooth(0.22, 0.42, pnoise(n, 6, 638, 3)); wear = pnoise(n, 26, 639, 4)
    H = step * smooth(0.15, 0.5, pnoise(n, 7, 640, 3) + 0.2) + (br - 0.5) * 1.0 - joint * 2.2 + wear * 0.8; gx, gy = slope(blur(H, 1.2), ppu); lit = march(blur(H, 1), ppu, 0.7, 0.3, 16)
    a = grade(s['alb'], (196, 176, 146), 0.08, 0.35) * (lum(g['alb']) / lum(g['alb']).mean())[..., None] ** 0.35; pal = np.array([[1.03, 1.0, 0.95], [0.92, 0.84, 0.76], [1.07, 1.05, 1.02], [0.97, 0.89, 0.79]], F); band = pal[(tone[i][..., 0] * 4).astype(int) % 4]; band = np.dstack([blur(band[..., c], 2) for c in range(3)]); fine = 0.97 + 0.05 * np.sin(v * 2 * np.pi * 5 + 3 * wear)
    a = a * band * fine[..., None] * (0.84 + 0.32 * br)[..., None]; dust = smooth(0.62, 0.8, pnoise(n, 8, 641, 5) + 0.25 * (u - 0.5)); a = mix(a, np.broadcast_to(col(178, 136, 88), a.shape) * (0.85 + 0.25 * FR.grain2(n, 642))[..., None], dust * 0.85); a = a * (0.5 + 0.5 * lit)[..., None] * (1 - 0.62 * joint)[..., None]; q = 1 - 0.7 * dust
    emit('hv-slab', fit(a, (178, 154, 122)), np.clip(gx, -1.6, 1.6) * q + s['sx'] * 0.3 * q + g['sx'] * 0.5 * q, np.clip(gy, -1.6, 1.6) * q + s['sy'] * 0.3 * q + g['sy'] * 0.5 * q, norm01(H, 1, 99) * 0.7 + 0.3 * (1 - joint))

if __name__ == '__main__':
    for k in ARGS.get('only', 'dunes,dust,ice,soil,clay,slab').split(','): print(k, flush=True); globals()['bake_' + k]()
