#!/usr/bin/env python3
"""Drifts snow over the baked nest floor (fr-floor, from frost25.js kit=nests only=floor): it lies in the hollows between the roots and
   thickens toward the rim, while the warm middle stays bare. python3 tools/bake/frost25_floor.py <dir of the unfrosted fr-floor*.webp> assets/painted/t25"""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, zoom
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src + '/fr-floor.webp').convert('RGBA'); A = np.asarray(im).astype(np.float32); S = A.shape[0]
Ni = Image.open(src + '/fr-floor-n.webp').convert('RGBA'); N = np.asarray(Ni).astype(np.float32); n = N.shape[0]
rng = np.random.default_rng(7)
def noise(c, o):  # smooth noise, 0-1
    v = np.zeros((n, n), np.float32); a = 1
    for k in range(o):
        g = rng.random((c * 2**k + 3,) * 2).astype(np.float32); z = zoom(g, n / (c * 2**k), order=1)[:n, :n]; v += z * a; a *= .55
    v -= v.min(); return v / v.max()
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
y, x = np.mgrid[0:n, 0:n] / n * 2 - 1; r = np.hypot(x, y)
lum = np.asarray(Image.fromarray(A[..., :3].mean(-1).astype(np.uint8)).resize((n, n), Image.LANCZOS)).astype(np.float32)
hollow = sm(-4, 9, blur(lum, 14) - lum)                      # darker than its surroundings: between the roots
up = sm(.72, .95, N[..., 2] / 127.5 - 1)
w = sm(.5, .78, r * .62 + (noise(7, 5) - .5) * .75 + hollow * .16 + up * .1) * (.55 + .45 * up)
w = np.clip(blur(w, 1.2), 0, 1) * .96
W = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)).astype(np.float32)[..., None] / 255
snow = np.array([150, 158, 172], np.float32) * (1 + (np.asarray(Image.fromarray((noise(60, 3) * 255).astype(np.uint8)).resize((S, S))).astype(np.float32)[..., None] / 255 - .5) * .12)
A[..., :3] = A[..., :3] * (1 - W) + snow * W
Image.fromarray(np.clip(A, 0, 255).astype(np.uint8)).save(out + '/fr-floor.webp', quality=88, method=4)
f = (w * .7)[..., None]; N[..., :3] = N[..., :3] * (1 - f) + np.array([128, 128, 255], np.float32) * f
Image.fromarray(np.clip(N, 0, 255).astype(np.uint8)).save(out + '/fr-floor-n.webp', lossless=True, method=2)
