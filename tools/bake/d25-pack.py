#!/usr/bin/env python3
"""Packs the square-cell sheets of the 2.5D Diapason (what diapason25.mjs bakes) into tight ones: every cell is cut to what is drawn in it.

  python3 -I tools/bake/d25-pack.py <dir with d25-*.webp and d25.layout.json>      diapason25.mjs runs it by itself after a full bake

Writes assets/painted/d25-*.webp and the table D25L in js/09b-diapason25.js. parts[p].at[i] belongs to parts[p].files[i]: [sheet w, sheet h, then
x, y, w, h, ox, oy per cell] (cell = pitch * yaws + yaw) in colour px; ox, oy = where the piece sits in its c x c cell. No heading or pitch is left out.
-n and -h are half size (the height of the plates and the tail, smooth as it is, a quarter), glow a quarter. Everything is a multiple of 4, so all layers cut at
whole pixels, with at least 2 px of air all round. d25Blit tells the sheets of a part apart by their proportions, so those must differ.

The sheets in the repo were packed from the square ones of commit adfbc82 (git show adfbc82:assets/painted/d25-seg-0.webp ...), not baked again."""
import json, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skyline import pack
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
OUT, JS = os.path.join(ROOT, 'assets/painted'), os.path.join(ROOT, 'js/09b-diapason25.js')
AIR = 2
H4 = ('seg', 'tail')  # parts whose height layer is a quarter


def quarter(h):  # half-size height to a quarter, weighted by alpha, then grown into the air so that no edge fades to the floor
    a = np.asarray(h).astype(np.float32); w = a[:, :, 3] / 255; H, W = w.shape; box = lambda q: q.reshape(H // 2, 2, W // 2, 2).sum((1, 3))
    m = box(w); v = box(a[:, :, 0] * w) / np.maximum(m, 1e-6); on = m > 0
    for _ in range(3):
        s, n = np.zeros_like(v), np.zeros_like(v)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): r = np.roll(on, (dy, dx), (0, 1)); s += np.roll(v, (dy, dx), (0, 1)) * r; n += r
        v = np.where(on, v, s / np.maximum(n, 1)); on |= n > 0
    v = (v + .5).astype(np.uint8); return Image.fromarray(np.dstack([v, v, v, np.where(on, 255, 0).astype(np.uint8)]), 'RGBA')


def sheet(d, f, C, h4):
    im = Image.open(os.path.join(d, f + '.webp')).convert('RGBA'); cols, rows = im.width // C, im.height // C; a = np.asarray(im)[:, :, 3] > 1; R = []
    for j in range(cols * rows):
        x, y = j % cols * C, j // cols * C; q = a[y:y + C, x:x + C]; ys, xs = np.flatnonzero(q.any(1)), np.flatnonzero(q.any(0))
        lo = lambda v: max(0, int(v[0]) - AIR) // 4 * 4; hi = lambda v: min(C, (int(v[-1]) + 1 + AIR + 3) // 4 * 4)
        R.append((x, y, lo(xs), lo(ys), hi(xs), hi(ys)))
    W, H, pos = pack([(r[4] - r[2], r[5] - r[3]) for r in R]); mb = 0
    src = lambda l: Image.open(os.path.join(d, f + l + '.webp')).convert('RGBA')
    for l, k in (('', 1), ('-n', 2), ('-h', 4 if h4 else 2), ('-g', 4)):
        s = im if not l else quarter(src(l)) if l == '-h' and h4 else src(l); q = im.width // s.width; out = Image.new('RGBA', (W // k, H // k))
        for (x, y, x0, y0, x1, y1), p in zip(R, pos):
            c = s.crop(((x + x0) // q, (y + y0) // q, (x + x1) // q, (y + y1) // q))
            if q != k: c = c.convert('RGBa').resize(((x1 - x0) // k, (y1 - y0) // k), Image.BOX).convert('RGBA')
            out.paste(c, (p[0] // k, p[1] // k))
        out.save(os.path.join(OUT, f + l + '.webp'), 'WEBP', **(dict(lossless=True, exact=True, quality=60, method=4) if l else dict(quality=100, method=4))); mb += out.width * out.height * 4 / 1048576
    used = sum((r[4] - r[2]) * (r[5] - r[3]) for r in R)
    print('%-12s %dx%d -> %dx%d, %.0f%% full, %.1f MB with its layers' % (f, im.width, im.height, W, H, used / W / H * 100, mb), flush=True)
    return [W, H] + [v for r, p in zip(R, pos) for v in (p[0], p[1], r[4] - r[2], r[5] - r[3], r[2], r[3])], mb


def main(d):
    L = json.load(open(os.path.join(d, 'd25.layout.json'))); t = 0
    assert os.path.realpath(d) != os.path.realpath(OUT), 'the sheets in assets/painted are packed already: bake into another folder'
    for p, P in L['parts'].items():
        P['at'] = []
        for f in P['files']: at, mb = sheet(d, f, P['c'], p in H4); P['at'].append(at); t += mb
        assert len({a[0] / a[1] for a in P['at']}) == len(P['at']), 'two sheets of ' + p + ' have the same proportions'
    s = open(JS).read(); a, b = s.index('/*D25L<*/') + 9, s.index('/*>D25L*/')
    open(JS, 'w').write(s[:a] + json.dumps(L, separators=(',', ':')) + s[b:]); print('all: %.0f MB decoded, D25L written' % t)


if __name__ == '__main__': main(sys.argv[1])
