#!/usr/bin/env python3
"""The soft part of the 2.5D wildlife (js/07v-life25.js); the animals themselves are tools/bake/p25/life.js.
usage: python3 tools/bake/life25.py [out=assets/painted/p25]      about 20 s, deterministic; `trim` = only drop the layers the game doesn't use
  life-prints-<planet>.webp   tracks seen from straight above, 64 px cells, 16 headings across; rows: boot, claw of a heavy, walker foot, tyre, small paws, claw dots.
        Colour is what a dent does to the ground under the 2.5D sun (dark and light with alpha)
  life-bits-<planet>.webp   1024 x 320: 4 puffs of 128 | 4 wisps of drift, 256 x 64 | 2 x 8 tumbling leaves / ash flakes / snow clods of 64 | (last row) blown grass, unused cells empty
  life-jelly.webp, -g       the ice jelly, 8 frames of its pulse
  life-shadow.webp          what passes overhead: a soft shape, nose to the right"""
import sys, os
import numpy as np
from PIL import Image
out = next((a[4:] for a in sys.argv[1:] if a.startswith('out=')), os.path.join(os.path.dirname(__file__), '../../assets/painted/p25'))
os.makedirs(out, exist_ok=True)
if 'trim' in sys.argv: # after p25-run.mjs life: the game draws the animals without normals and heights
    import json
    P = os.path.join(out, 'life.json'); J = json.load(open(P))
    for n, A in J.items():
        A['layers'] = A['layers'].replace('n', '').replace('h', '')
        for l in 'nh':
            if os.path.exists(os.path.join(out, n + '-' + l + '.webp')): os.remove(os.path.join(out, n + '-' + l + '.webp'))
    json.dump(J, open(P, 'w'), separators=(',', ':')); sys.exit()
SUN = np.array([-.5, .3, .81]); SUN /= np.linalg.norm(SUN)
def save(name, a, q=90, lossless=False): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(out, name + '.webp'), quality=q, lossless=lossless, method=6, exact=lossless)
def noise(h, w, cells, seed, octv=4, gain=.5, tile=False):
    r = np.random.RandomState(seed); o = np.zeros((h, w)); amp = 1; tot = 0
    for k in range(octv):
        c = cells * 2 ** k; g = r.rand(c + 2, c + 2)
        y = np.arange(h) / max(h, w) * c; x = np.arange(w) / max(h, w) * c; yi = y.astype(int); xi = x.astype(int); fy = (y - yi)[:, None]; fx = (x - xi)[None]; fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        o += amp * ((g[yi][:, xi] * (1 - fx) + g[yi][:, xi + 1] * fx) * (1 - fy) + (g[yi + 1][:, xi] * (1 - fx) + g[yi + 1][:, xi + 1] * fx) * fy); tot += amp; amp *= gain
    return o / tot
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# ---------- tracks ----------
C, SS = 64, 3; N = C * SS
yy, xx = np.mgrid[0:N, 0:N]; X0 = (xx + .5) / N * 2 - 1; Y0 = (yy + .5) / N * 2 - 1
def ell(x, y, cx, cy, rx, ry, a=0): c, s = np.cos(a), np.sin(a); dx, dy = x - cx, y - cy; return np.hypot((dx * c + dy * s) / rx, (dy * c - dx * s) / ry) * min(rx, ry) - min(rx, ry) # rough distance
def boot(x, y): d = np.minimum(ell(x, y, .17, 0, .40, .21), ell(x, y, -.36, .01, .21, .18)); return d, .035 * np.sign(np.sin(x * 38)) * (d < -.03)
def heavy(x, y):
    x, y = x * 1.42 + .12, y * 1.42
    d = ell(x, y, -.16, 0, .26, .22)
    for a in (-.62, 0, .62): d = np.minimum(d, ell(x, y, .02 + .42 * np.cos(a), .46 * np.sin(a), .34, .085, a))
    return d, 0
def mech(x, y):
    x, y = x * 1.3 + .06, y * 1.3
    d = ell(x, y, -.14, 0, .44, .4)
    for a in (-.5, 0, .5): d = np.minimum(d, ell(x, y, .34 + .2 * np.cos(a), .46 * np.sin(a) * 1.1, .24, .13, a))
    return d, .03 * np.sign(np.sin(x * 26)) * (d < -.05)
def tyre(x, y): d = np.abs(y) - .3 ; return d, .055 * np.sign(np.sin((x + np.abs(y) * .9) * 6 * np.pi)) * (d < -.03)
def paws(x, y): return np.minimum(np.minimum(ell(x, y, .34, .24, .27, .12), ell(x, y, .34, -.24, .27, .12)), np.minimum(ell(x, y, -.4, .09, .13, .1), ell(x, y, -.62, -.07, .13, .1))), 0
def dots(x, y):
    d = np.full_like(x, 9.)
    for i, px in enumerate((-.6, -.15, .3, .72)): d = np.minimum(d, np.minimum(ell(x, y, px, .52, .12, .07, .5), ell(x, y, px + .2, -.52, .12, .07, -.5)))
    return d, 0
KINDS = [boot, heavy, mech, tyre, paws, dots]
grain = noise(N, N, 12, 5) - .5
PL = { # wall softness, how far the rim is thrown up, relief, colour in the shade, colour in the light, strength of the dark floor, noise at the edge
  'frost': (.15, .55, .62, (44, 66, 104), (250, 252, 255), .62, .10), 'ash': (.17, .4, .42, (16, 14, 18), (214, 204, 196), .60, .12), 'hive': (.14, .35, .40, (30, 15, 8), (244, 204, 158), .58, .12) }
def layer(fn, a, soft, rim, rel, edge):
    c, s = np.cos(a), np.sin(a); x = X0 * c + Y0 * s; y = Y0 * c - X0 * s; d, tread = fn(x, y); d = d + grain * edge
    h = -sm(soft * .35, -soft, d) + rim * np.exp(-((d - soft * .75) / (soft * .55)) ** 2) * (.75 + grain * 1.6) + tread
    ends = sm(1, .78, np.maximum(np.abs(X0), np.abs(Y0))) if fn is not tyre else sm(1, .8, np.abs(x)) * sm(1, .9, np.maximum(np.abs(X0), np.abs(Y0)))
    h = h * ends; gy, gx = np.gradient(h, 2 / N); n = np.stack([-gx * rel * .3, -gy * rel * .3, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return h, n
down = lambda a: a.reshape(C, SS, C, SS, -1).mean((1, 3))
for pl, (soft, rim, rel, dk, lt, fl, edge) in PL.items():
    im = np.zeros((C * len(KINDS), C * 16, 4))
    for k, fn in enumerate(KINDS):
        for i in range(16):
            h, n = layer(fn, i / 16 * 2 * np.pi, soft, rim, rel * (1 if k != 5 else .7), edge * (1 if k != 5 else .4)); L = (n @ SUN) - SUN[2] # how much lighter or darker than flat ground
            dark = np.clip(-L * 2.1, 0, 1) + np.clip(-h, 0, 1) * fl; light = np.clip(L * 2.3, 0, 1) * (1 if pl == 'frost' else .5); dark = np.clip(dark, 0, .88); al = np.clip(dark + light * (1 - dark), 0, 1)
            col = (np.array(dk)[None, None] * dark[..., None] + np.array(lt)[None, None] * (light * (1 - dark))[..., None]); p = down(np.concatenate([col, al[..., None]], -1)); a = p[..., 3:]; im[k * C:(k + 1) * C, i * C:(i + 1) * C] = np.concatenate([p[..., :3] / np.maximum(a, 1e-3), a * 255], -1)
    save('life-prints-' + pl, im, 92)

# ---------- puffs, drift, loose things ----------
BITS = {'frost': ((226, 236, 248), (150, 172, 204)), 'ash': ((168, 158, 152), (84, 78, 80)), 'hive': ((206, 164, 124), (124, 84, 58))}
def leaf(kind, v, f, S=64, ss=4):
    n = S * ss; y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = (y + .5) / n * 2 - 1; r = np.random.RandomState(40 + v); th = f / 8 * 2 * np.pi; tilt = abs(np.cos(th)) * .8 + .2; a = .5 + v * 1.3 + f * .26; c, s = np.cos(a), np.sin(a); u = (x * c + y * s) / .74; w = (y * c - x * s) / .74 / tilt; g = noise(n, n, 9, 70 + v)
    if kind == 'hive': d = 1 - np.abs(u) ** 1.8 - (np.abs(w - .16 * u * u) / (.40 if v == 0 else .26)) ** 1.4; ribs = .85 + .15 * np.cos((u * 9 - np.abs(w) * 9) * 2); base = np.array([(150, 128, 52), (164, 92, 44)][v]); mid = np.exp(-(w / .05) ** 2) * .35; sh = (.62 + .5 * (np.cos(th) > 0) * .6 + .25 * g + mid) * ribs
    elif kind == 'ash': d = .72 - np.hypot(u, w * 1.1) + (g - .5) * 1.5; base = np.array([(150, 146, 146), (92, 88, 92)][v]); sh = .6 + .7 * g + .15 * np.cos(th)
    else: d = .5 - np.hypot(u, w * .9) + (g - .5) * .9; base = np.array((214, 226, 240)); sh = .72 + .5 * (-x * .5 - y * .6) + .3 * g
    al = sm(0, .12, d); p = np.concatenate([np.clip(base * sh[..., None], 0, 255) * al[..., None], al[..., None]], -1).reshape(S, ss, S, ss, 4).mean((1, 3)); aa = p[..., 3:]; return np.concatenate([p[..., :3] / np.maximum(aa, 1e-3), aa * 255], -1)
for pl, (hi, lo) in BITS.items():
    im = np.zeros((320, 1024, 4))
    for v in range(4):
        y, x = np.mgrid[0:128, 0:128]; x = (x + .5) / 64 - 1; y = (y + .5) / 64 - 1; g = noise(128, 128, 4, 10 + v, 5, .55); g2 = noise(128, 128, 4, 30 + v, 5, .55); r = np.hypot(x, y); d = sm(.98, .2, r + (.5 - g) * .85) * sm(1, .8, r); lum = np.clip(.62 - x * .22 - y * .42 + (g2 - .5) * 1.1, 0, 1)[..., None]
        im[0:128, v * 128:(v + 1) * 128] = np.concatenate([np.array(lo) * (1 - lum) + np.array(hi) * lum, (d * 235)[..., None]], -1)
        # drift: a braid of thin threads, each with its own beginning and end, in a breath of haze
        y, x = np.mgrid[0:64, 0:256]; x = (x + .5) / 128 - 1; y = (y + .5) / 32 - 1; rr = np.random.RandomState(50 + v); d = np.zeros((64, 256)); wv = .2 * np.sin(x * 2.2 + v * 1.7)
        for k in range(15): c = rr.uniform(-.55, .6); L0 = rr.uniform(.35, .85); y0 = rr.normal(0, .3); u = np.clip((x - c) / L0, -1, 1); line = y0 * (1 - .35 * np.abs(x)) + wv + .07 * np.sin(x * rr.uniform(3, 7) + k); wd = rr.uniform(.035, .085) * (1.15 - np.abs(u)); d = np.maximum(d, np.exp(-((y - line) / np.maximum(wd, .02)) ** 2) * (1 - u * u) ** 1.5 * rr.uniform(.45, 1))
        d = np.clip(d + .22 * np.exp(-((y - wv) / .42) ** 2) * (1 - np.clip(np.abs(x), 0, 1) ** 2) ** 2, 0, 1) * sm(1, .8, np.abs(y)); im[128:192, v * 256:(v + 1) * 256] = np.concatenate([np.broadcast_to(np.array(hi), (64, 256, 3)) * 1., (d * 255)[..., None]], -1)
    for v in range(2):
        for f in range(8): im[192:256, (v * 8 + f) * 64:(v * 8 + f + 1) * 64] = leaf(pl, v, f)
    save('life-bits-' + pl, im[:256], 90)

# ---------- the ice jelly ----------
KY, KZ = np.sin(np.radians(55)), np.cos(np.radians(55)); W, H, S2 = 192, 288, 2; sheet = np.zeros((H, W * 8, 4)); glow = np.zeros((H // 2, W * 4, 4))
for f in range(8):
    ph = f / 8 * 2 * np.pi; c = np.sin(ph); R = 1 - .13 * c; Hh = .78 + .2 * c; h, w = H * S2, W * S2; y, x = np.mgrid[0:h, 0:w]; u = (x + .5 - w / 2) / (w * .43); v = (y + .5 - h * .33) / (w * .43) # screen, bell radius 1, y down
    # screen v = Y*KY - Z*KZ. ray: (u, v*KY, -v*KZ) + t*(0, KZ, KY)
    ox, oy, oz = u, v * KY, -v * KZ; A = (KZ / R) ** 2 + (KY / Hh) ** 2; B = oy * KZ / R ** 2 + oz * KY / Hh ** 2; Cc = (ox ** 2 + oy ** 2) / R ** 2 + oz ** 2 / Hh ** 2 - 1; D = B * B - A * Cc; ok = D > 0; q = np.sqrt(np.maximum(D, 0)); col = np.zeros((h, w, 3)); al = np.zeros((h, w)); gl = np.zeros((h, w))
    def over(c1, a1):
        global col, al
        col = col * (1 - a1)[..., None] + np.asarray(c1) * a1[..., None]; al = al * (1 - a1) + a1
    def line(P, wd, c1, a1): # curve in screen units, thin, fading along its length
        global gl
        a = np.zeros((h, w)); 
        for i in range(len(P) - 1):
            (x0, y0), (x1, y1) = P[i], P[i + 1]; dx, dy = x1 - x0, y1 - y0; L = dx * dx + dy * dy; bx = (min(x0, x1) - .12, max(x0, x1) + .12, min(y0, y1) - .12, max(y0, y1) + .12)
            i0, i1 = [int(np.clip(k * w * .43 + w / 2, 0, w)) for k in bx[:2]]; j0, j1 = [int(np.clip(k * w * .43 + h * .33, 0, h)) for k in bx[2:]]
            U, V = u[j0:j1, i0:i1], v[j0:j1, i0:i1]; t = np.clip(((U - x0) * dx + (V - y0) * dy) / L, 0, 1); k = (i + t) / (len(P) - 1); ww = wd * (1 - .75 * k); a[j0:j1, i0:i1] = np.maximum(a[j0:j1, i0:i1], np.exp(-(((U - x0 - t * dx) ** 2 + (V - y0 - t * dy) ** 2) / ww ** 2)) * (1 - k) ** .8)
        over(c1, a * a1); gl += a * a1 * .5
    for j in range(14): # threads from the rim
        a = j / 14 * 2 * np.pi + .2; bx, by = np.cos(a) * R * .93, np.sin(a) * R * .93; Ln = 1.9 + .5 * np.sin(j * 2.3); line([(bx * (1 - .25 * k / 9) + .10 * np.sin(k * .7 - ph + j) * k / 9, by * KY + k / 9 * Ln * (1 - .1 * c) * .92) for k in range(10)], .022, (.80, .90, 1.), .8)
    for j in range(4): # ruffled arms from the middle
        a = j / 4 * 2 * np.pi + .5; line([(np.cos(a) * .2 + .13 * np.sin(k * .9 - ph + j * 1.7) * (k / 11 + .2), np.sin(a) * .16 + k / 11 * 1.55 * (1 - .12 * c) + .05) for k in range(12)], .085, (.86, .84, .98), .55)
    for sgn in (-1, 1): # far wall, then near wall
        t = (-B + sgn * q) / A; Z = oz + t * KY; Y = oy + t * KZ; hit = ok & (Z > -.02); n = np.stack([ox / R ** 2, Y / R ** 2, Z / Hh ** 2], -1); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6); nv = np.abs(n[..., 1] * KZ + n[..., 2] * KY); fr = (1 - nv) ** 2.2; an = np.arctan2(Y, ox); rr = np.hypot(ox, Y) / R
        rib = np.exp(-(np.sin(an * 8) / .32) ** 2) * sm(.15, .5, rr); lip = np.exp(-((rr - .97) / .05) ** 2); hl = np.clip(n @ SUN, 0, 1); spec = np.clip(n @ ((SUN + np.array([0, KZ, KY])) / np.linalg.norm(SUN + np.array([0, KZ, KY]))), 0, 1) ** 60 * (sgn > 0)
        a = hit * np.clip(.10 + .62 * fr + .22 * rib + .4 * lip, 0, .9) * (.7 if sgn < 0 else 1); base = np.array([.52, .74, .95]) * (.45 + .6 * hl)[..., None] + (fr * .5 + rib * .15 + lip * .3)[..., None] * np.array([.75, .85, 1.]); over(np.clip(base, 0, 1), a); over(np.ones(3), hit * spec * .9); gl += hit * (.25 * fr + .3 * lip + .15 * rib)
        if sgn < 0: org = np.exp(-(((u) ** 2 + ((v + .22) / .8) ** 2) / .075)) * (.6 + .4 * np.cos(np.arctan2(v + .22, u) * 4) ** 2); over((.86, .70, .92), np.clip(org, 0, 1) * .75); gl += org * .8
    p = np.concatenate([col * 255, al[..., None]], -1).reshape(H, S2, W, S2, 4).mean((1, 3)); aa = p[..., 3:]; sheet[:, f * W:(f + 1) * W] = np.concatenate([p[..., :3] / np.maximum(aa, 1e-3), aa * 255], -1); g = np.clip(gl.reshape(H // 2, 4, W // 2, 4).mean((1, 3)), 0, 1)[..., None]; glow[:, f * W // 2:(f + 1) * W // 2] = np.concatenate([np.broadcast_to(np.array([140, 190, 255.]), (H // 2, W // 2, 3)), g * 255], -1)
save('life-jelly', sheet, 90); save('life-jelly-g', glow, 85)

# ---------- the great shadow ----------
w, h = 512, 256; y, x = np.mgrid[0:h, 0:w]; x = (x + .5) / w * 2 - 1; y = (y + .5) / h * 2 - 1; ay = np.abs(y)
body = 1 - ((x - .35) / .5) ** 2 - (y / .17) ** 2; lead = .62 - ay * .55 - ay ** 3 * .25; trail = .02 - ay * .50 + .16 * np.sin(np.clip(ay, 0, 1) * np.pi) ; wing = np.minimum(lead - x, x - trail) * 3 * sm(1, .9, ay); tail = .05 * (1 - np.clip(-x, 0, 1)) + .012 - np.abs(y - .05 * np.sin(x * 5)); tail = np.where((x < .1) & (x > -.93), tail * 7, -1); fluke = (.13 - np.hypot((x + .9) / .55, (ay - .10) * 1.0)) * 5
head = .16 - np.hypot(x - .72, (ay - .12) * 1.5); d = np.maximum.reduce([body * .5, wing, tail, fluke, head * 3]); a = np.clip(d * 6 + .3, 0, 1)
from PIL import ImageFilter
m = Image.fromarray((a * sm(1, .93, np.abs(x)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7)); o = np.zeros((h, w, 4)); o[..., :3] = (10, 14, 26); o[..., 3] = np.asarray(m); save('life-shadow', o, 85)
print('ok', out)
