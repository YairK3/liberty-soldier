#!/usr/bin/env python3
"""UNLIT tileable materials of the hive planet for the 2.5D terrain shader: same method and files as mats25.py (read that first).

   python3 tools/bake/mats25_fetch.py                                       # once: the CC0 scans, into /tmp/t25/src
   python3 tools/bake/hive25_mats.py [only=soil,clay,...] [prev=/tmp/t25/mats]

   hv-soil red-brown earth with stones; hv-clay cracked dry clay; hv-damp dark lumpy ground (also under mud and water); hv-gravel grey scree;
   hv-wall sandstone face: blocks and seams with thin beds of red shale; hv-dirt cut earth in layers; hv-moss turf of moss and short grass;
   hv-slab pale worn bedrock with moss in the joints."""
import json, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import mats25 as M
from mats25 import F, ARGS, col, pnoise, scan, tile, slope, grade, fit, mix, cavity, highpass, emit, voro, smooth, lum, blur, norm01, ndi

if os.path.exists(os.path.join(M.OUT, 'mats.json')): M.UNITS.update({k: v['units'][0] for k, v in json.load(open(os.path.join(M.OUT, 'mats.json'))).items()})
UN = {'soil': 512, 'clay': 512, 'damp': 512, 'gravel': 512, 'wall': 256, 'dirt': 128, 'moss': 512, 'slab': 512}
M.UNITS.update({'hv-' + k: v for k, v in UN.items()})
def tint(a, m, rgb): return a * (1 + (np.array(rgb, F) - 1) * m[..., None])
def drift(n, cells, seed, k): return (1 - k / 2 + k * pnoise(n, cells, seed, 4))[..., None]

def bake_soil():
    n = 2048; s = tile(scan('red_laterite_soil_stones', 1024, 1.1, flat=0.8), n, 111, 6); b = tile(scan('red_mud_stones', 1024, 1.0, flat=0.8), n, 112, 6)
    w = smooth(0.42, 0.6, pnoise(n, 6, 113, 5) + 0.12 * (s['h'] - b['h'])); h = mix(norm01(highpass(s['h'], 50, 0.1)), norm01(highpass(b['h'], 50, 0.1)), w)
    a = mix(grade(s['alb'], (112, 86, 70), 0.5, 0.95), grade(b['alb'], (106, 74, 58), 0.35, 0.9), w)
    a = tint(a, smooth(0.5, 0.85, pnoise(n, 9, 114, 5)), (0.72, 0.74, 0.78)); a = tint(a, smooth(0.62, 0.8, pnoise(n, 26, 116, 4)) * 0.8, (0.9, 1.08, 0.62))      # damp stains, a film of algae
    a = a * (0.6 + 0.4 * mix(s['ao'], b['ao'], w))[..., None] * (0.75 + 0.25 * cavity(h, 8, 3))[..., None] * drift(n, 4, 115, 0.3)
    emit('hv-soil', fit(a, (108, 82, 66)), mix(s['sx'], b['sx'], w), mix(s['sy'], b['sy'], w), h)

def bake_clay():
    n = 2048; s = tile(scan('dry_ground_01', 1024, 1.2, flat=0.8), n, 121, 5); h = norm01(highpass(s['h'], 60, 0.15)); g = tile(scan('red_laterite_soil_stones', 1024, 0.7, flat=1), n, 122, 6)
    e, rnd, bx, by = voro(n, 11, 123, 1.5); d = e + (pnoise(n, 50, 124, 4) - 0.5) * 16; wid = -9 + 17 * smooth(0.3, 0.8, pnoise(n, 5, 125, 4)); plate = smooth(-1, 6, d - wid)          # big curled plates over the scan's crazing
    H = plate * 2.2 + (1 - np.exp(-np.maximum(d, 0) / 30)) * -1.4 * plate + (rnd - 0.5) * plate * 0.8; gx, gy = slope(blur(H, 1.0), 4)
    a = grade(s['alb'], (120, 102, 86), 0.35, 0.8) * (0.86 + 0.28 * rnd)[..., None]; a = mix(grade(g['alb'], (70, 52, 42), 0.3, 0.9), a, 0.12 + 0.88 * plate)
    a = a * (0.6 + 0.4 * s['ao'])[..., None] * (0.7 + 0.3 * cavity(h, 7, 3.5))[..., None] * drift(n, 5, 126, 0.3)
    emit('hv-clay', fit(a, (112, 93, 78)), s['sx'] + gx, s['sy'] + gy, norm01(H) * 0.6 + h * 0.4)

def bake_damp():
    n = 2048; s = tile(scan('brown_mud_03', 1536, 1.1, flat=0.8), n, 131, 5); l = tile(scan('brown_mud_leaves_01', 1024, 1.1, flat=0.9), n, 132, 6); h = norm01(highpass(s['h'], 90, 0.2))
    w = smooth(0.52, 0.64, pnoise(n, 7, 133, 5) + 0.2 * (norm01(highpass(l['h'], 30, 0)) - 0.5)) * 0.9
    a = mix(grade(s['alb'], (78, 65, 56), 0.4, 0.9), grade(l['alb'], (74, 68, 44), 0.6, 0.95), w)
    a = a * (0.55 + 0.45 * mix(s['ao'], l['ao'], w))[..., None] * (0.7 + 0.3 * cavity(h, 12, 3))[..., None] * drift(n, 4, 134, 0.4)
    emit('hv-damp', fit(a, (74, 63, 52)), mix(s['sx'], l['sx'], w), mix(s['sy'], l['sy'], w), mix(h, norm01(l['h']), w * 0.6))

def bake_gravel():
    n = 2048; s = tile(scan('rocks_ground_01', 1024, 1.0, flat=0.7), n, 141, 6, hk=1.6); g = tile(scan('gravel_stones', 1024, 1.0, flat=0.8), n, 142, 6); h = norm01(highpass(s['h'], 45, 0.1))
    w = smooth(0.45, 0.58, pnoise(n, 8, 143, 5)); a = mix(grade(s['alb'], (104, 97, 88), 0.45, 0.9), grade(g['alb'], (98, 90, 80), 0.35, 0.85), w)
    soil = smooth(0.45, 0.15, h) * 0.75; a = mix(a, a * np.array([0.78, 0.58, 0.44], F), soil); a = tint(a, smooth(0.55, 0.8, pnoise(n, 34, 144, 4)) * smooth(0.4, 0.8, h), (0.72, 0.92, 0.5))   # earth between, moss on top
    a = a * (0.6 + 0.4 * mix(s['ao'], g['ao'], w))[..., None] * (0.68 + 0.32 * cavity(h, 7, 3.5))[..., None] * drift(n, 4, 145, 0.3)
    emit('hv-gravel', fit(a, (96, 86, 75)), mix(s['sx'], g['sx'], w), mix(s['sy'], g['sy'], w), mix(h, norm01(highpass(g['h'], 45, 0.1)), w))

def bake_moss():
    n = 2048; s = tile(scan('aerial_grass_rock', 1024, 1.0, flat=0.8), n, 151, 6); g = tile(scan('forrest_ground_01', 1024, 1.2, flat=0.9), n, 152, 6)
    tuft = 1 - norm01(blur(pnoise(n, 70, 153, 3) * 0.6 + pnoise(n, 24, 154, 3) * 0.4, 1.5)); H = (1 - tuft) * 5 + pnoise(n, 220, 155, 2) * 0.8; gx, gy = slope(H, 4)                # cushions
    hg = norm01(highpass(g['h'], 24, 0)); a = grade(g['alb'], (92, 96, 44), 0.5, 1.0) * (lum(s['alb']) / lum(s['alb']).mean())[..., None] ** 0.5
    a = tint(a, smooth(0.45, 0.75, pnoise(n, 7, 156, 5)), (1.32, 1.08, 0.7)); a = tint(a, smooth(0.5, 0.8, pnoise(n, 18, 157, 4)), (0.62, 0.82, 0.7)); a = tint(a, smooth(0.66, 0.8, pnoise(n, 44, 158, 3)), (1.35, 0.85, 0.6))   # straw, deep green, rust
    a = a * (0.55 + 0.45 * g['ao'])[..., None] * (0.5 + 0.8 * (1 - tuft))[..., None] * drift(n, 4, 159, 0.3); bare = smooth(0.62, 0.74, pnoise(n, 9, 160, 5) + 0.3 * (tuft - 0.5)); d = tile(scan('red_laterite_soil_stones', 1024, 1.0), n, 150, 6); a = mix(fit(a, (88, 86, 46)), fit(d['alb'], (92, 70, 55)), bare)
    emit('hv-moss', a, g['sx'] + gx, g['sy'] + gy, norm01(H) * 0.6 + hg * 0.4)

def bake_slab():
    n = 2048; s = scan('rock_pitted_mossy', n, 1.0, flat=0.8); fine = tile(scan('red_laterite_soil_stones', 1024), n, 161, 6); g = tile(scan('seaside_rock', 1024, 0.6, flat=1), n, 162, 6)
    h = norm01(highpass(s['h'], 120, 0.15)); low = norm01(0.6 * h + 0.4 * s['ao']); fill = smooth(0.42, 0.24, blur(low, 2) + 0.24 * (pnoise(n, 9, 163, 4) - 0.5)); moss = smooth(0.5, 0.3, blur(low, 3) + 0.5 * (pnoise(n, 11, 164, 5) - 0.42))
    a = grade(s['alb'], (150, 126, 98), 0.4, 0.75) * (lum(g['alb']) / lum(g['alb']).mean())[..., None] ** 0.4
    a = mix(a, grade(fine['alb'], (104, 78, 60), 0.3, 0.9), fill * 0.85); a = mix(a, np.broadcast_to(col(86, 90, 42), a.shape) * (0.6 + 0.8 * pnoise(n, 160, 165, 2))[..., None], moss * 0.75)
    a = tint(a, smooth(0.55, 0.9, pnoise(n, 7, 166, 5)), (0.86, 0.74, 0.62)) * (0.6 + 0.4 * s['ao'])[..., None] * drift(n, 6, 167, 0.3); f = 1 - 0.6 * fill
    emit('hv-slab', fit(a, (138, 115, 88)), s['sx'] * f + fine['sx'] * fill * 0.8 + g['sx'] * (1 - fill), s['sy'] * f + fine['sy'] * fill * 0.8 + g['sy'] * (1 - fill), h)

def bake_wall():
    n = 2048; ppu = n / 256; s = scan('marble_cliff_03', n, 1.0, flat=0.85); b = scan('cliff_side', n, 1.0, flat=0.9); g = tile(scan('seaside_rock', 1024, 0.8, flat=1), n, 171, 6)
    yy = np.mgrid[0:n, 0:n][0].astype(F) / n; r = np.random.default_rng(172); v = yy + (pnoise(n, 3, 173, 4) - 0.5) * 0.09      # beds of sandstone stand out by their own amount, soft shale between them is worn back
    m = 9; cut = np.sort((np.arange(m) + r.random(m) * 0.7) / m); v = np.mod(v, 1); idx = np.zeros((n, n), int); e = np.full((n, n), 9, F)
    for c in cut: idx += v > c; e = np.minimum(e, np.abs(np.mod(v - c + 0.5, 1) - 0.5))
    idx = np.mod(idx, m); out = r.random(m).astype(F)[idx]; soft = (r.random(m) > 0.72).astype(F)[idx]; soft = blur(soft, 4); tone = blur((0.8 + 0.42 * r.random(m)).astype(F)[idx], 4)
    ve, vr, _, _ = voro(n, 7, 174, 0.35); joint = np.exp(-np.maximum(ve, 0) / 6) * (1 - soft)
    hs = highpass(s['h'], 200, 0.2); hb = highpass(b['h'], 160, 0.2); H = blur(out, 5) * 4.5 - soft * 4 + (vr - 0.5) * 3.2 * (1 - soft) - joint * 2.4 - np.exp(-e * n / ppu / 0.8) * 2.2
    gx, gy = slope(blur(H, 2.0), ppu); sx = mix(s['sx'], b['sx'], soft) + np.clip(gx, -1.8, 1.8) * 0.75 + g['sx']; sy = mix(s['sy'], b['sy'], soft) + np.clip(gy, -1.8, 1.8) * 0.75 + g['sy']
    a = mix(grade(s['alb'], (162, 130, 92), 0.55, 0.8) * tone[..., None], grade(b['alb'], (112, 72, 50), 0.5, 0.75), soft * 0.9) * (lum(g['alb']) / lum(g['alb']).mean())[..., None] ** 0.5
    streak = norm01(ndi.gaussian_filter(pnoise(n, 48, 175, 2), (110, 3), mode='wrap')); a = tint(a, smooth(0.5, 0.95, 0.6 * streak + 0.4 * pnoise(n, 7, 176, 4)), (0.55, 0.48, 0.44))        # dark run-off
    ledge = smooth(0.35, 1.0, -blur(sy, 2)) * smooth(0.35, 0.65, pnoise(n, 14, 177, 4)); a = mix(a, np.broadcast_to(col(92, 96, 44), a.shape) * (0.5 + pnoise(n, 200, 178, 2))[..., None], ledge * 0.8)        # moss on whatever faces up
    h = norm01(H, 1, 99) * 0.55 + norm01(mix(hs, hb, soft)) * 0.45; a = a * (0.5 + 0.5 * mix(s['ao'], b['ao'], soft))[..., None] * (0.55 + 0.45 * cavity(h, 14, 4))[..., None] * (1 - 0.45 * joint)[..., None]
    emit('hv-wall', fit(a, (140, 111, 80)), sx, sy, h)

def bake_dirt():
    n = 1024; ppu = n / 128; s = scan('red_mud_stones', n, 1.2, flat=0.8); g = scan('rocks_ground_01', n, 0.9, flat=0.8)
    yy, xx = np.mgrid[0:n, 0:n].astype(F) / n; r = np.random.default_rng(181); v = np.mod(yy + (pnoise(n, 3, 182, 4) - 0.5) * 0.08, 1); m = 8; cut = np.sort((np.arange(m) + r.random(m) * 0.8) / m); idx = np.zeros((n, n), int)
    for c in cut: idx += v > c
    idx = np.mod(idx, m); tone = blur(np.array([1.0, 0.7, 1.3, 0.85, 1.12, 0.62, 1.2, 0.8], F)[idx], 3); out = blur(r.random(m).astype(F)[idx], 5); stony = blur((r.random(m) > 0.5).astype(F)[idx], 6)
    stones = smooth(0.56, 0.68, norm01(highpass(g['h'], 40, 0)) + 0.12 * (pnoise(n, 6, 183, 3) - 0.5)) * stony; hs = norm01(highpass(s['h'], 70, 0.1))
    q = pnoise(n, 9, 184, 3); rt = np.abs(np.mod(xx * 7 + (pnoise(n, 4, 185, 4) - 0.5) * 2.2, 1) - 0.5); roots = smooth(0.035, 0.012, rt / (0.3 + q)) * smooth(0.35, 0.6, pnoise(n, 5, 186, 3))                      # roots hanging out of the cut
    H = out * 2.4 + hs * 1.2 + stones * 1.5 + pnoise(n, 8, 187, 3) * 1.6 + roots * 1.8; gx, gy = slope(blur(H, 1.2), ppu)
    a = grade(s['alb'], (102, 70, 52), 0.35, 0.85) * tone[..., None]; a = mix(a, grade(g['alb'], (118, 102, 84), 0.3, 0.8), stones); a = mix(a, np.broadcast_to(col(66, 48, 34), a.shape), roots * 0.85)
    a = a * (0.6 + 0.4 * mix(s['ao'], g['ao'], stones))[..., None] * (0.6 + 0.4 * cavity(norm01(H), 7, 4))[..., None]
    emit('hv-dirt', fit(a, (98, 71, 54)), mix(s['sx'], g['sx'], stones) + gx * 0.8, mix(s['sy'], g['sy'], stones) + gy * 0.8, H)

if __name__ == '__main__':
    for k in ARGS.get('only', ','.join(UN)).split(','): print(k, flush=True); globals()['bake_' + k]()
