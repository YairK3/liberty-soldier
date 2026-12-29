#!/usr/bin/env python3
"""Packs p25 atlases (and the Escheat's) tighter, after p25-fit.py: cells are cut to what is drawn in them and laid out again without gaps.

  python3 -I tools/bake/p25-pack.py [name ...]     default: every atlas that gets at least SAVE MB smaller (all its layers together)

The pictures and their scale stay as they are. Cells only move by multiples of 4 colour px, so the smaller layers (3/4, half, a quarter) move by whole
pixels too. The ground shadows (-s, a few MB) are left alone. Colour is saved at quality 100,
the other layers lossless. Doing it again changes nothing for a sheet that is tight already.

The packed sheets in the repo came from those of commit adfbc82; a new bake (p25-all.sh, then p25-fit.py) has to go through this again."""
import glob, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skyline import pack
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
D = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/painted'))
SAVE, AIR = 1.5, 2


def one(dir, name, A, force):
    p = lambda l: os.path.join(dir, name + ('-' + l if l else '') + '.webp'); im = Image.open(p('')).convert('RGBA'); C = A['cells']; R = []
    if im.size != (A['w'], A['h']): return 0
    al = np.asarray(im)[:, :, 3] > 1
    for x, y, w, h, *_ in C:
        q = al[y:y + h, x:x + w]
        if w < 3 or h < 3 or not q.any(): R.append(None); continue
        ys, xs = np.flatnonzero(q.any(1)), np.flatnonzero(q.any(0)); lo = lambda o, v: (o + int(v[0]) - AIR) // 4 * 4; hi = lambda o, v: (o + int(v[-1]) + 1 + AIR + 3) // 4 * 4
        R.append((lo(x, xs), lo(y, ys), hi(x, xs), hi(y, ys)))
    I = [i for i, r in enumerate(R) if r]
    if not I: return 0
    try: W, H, pos = pack([(R[i][2] - R[i][0], R[i][3] - R[i][1]) for i in I])
    except AssertionError: return 0
    L = {l: Image.open(p(l)).convert('RGBA') for l in 'tnhg' if os.path.exists(p(l))}; full = sum(i.width * i.height for i in L.values()) + im.width * im.height
    save = full * 4 / 1048576 * (1 - W * H / (im.width * im.height))
    if save < SAVE and not force: return 0
    new = [[0, 0, 0, 0, c[4], c[5]] for c in C]
    for l, s in [('', im)] + list(L.items()):
        k = round(s.width / im.width * 4) / 4; out = Image.new('RGBA', (int(W * k), int(H * k))) # 1, 3/4, 1/2 or 1/4
        for i, (X, Y) in zip(I, pos):
            x0, y0, x1, y1 = R[i]; x, y, w, h, ax, ay = C[i]; c = np.array(s.crop((int(x0 * k), int(y0 * k), int(x1 * k), int(y1 * k)))); gx, gy = (np.arange(c.shape[1]) + .5) / k + x0, (np.arange(c.shape[0]) + .5) / k + y0
            e = .5 / k; c[(gy + e <= y) | (gy - e >= y + h)] = 0; c[:, (gx + e <= x) | (gx - e >= x + w)] = 0 # not the neighbour's pixels
            out.paste(Image.fromarray(c, 'RGBA'), (int(X * k), int(Y * k))); new[i] = [X, Y, x1 - x0, y1 - y0, round(ax + x - x0, 3), round(ay + y - y0, 3)]
        out.save(p(l), 'WEBP', **(dict(lossless=True, exact=True, quality=60, method=4) if l else dict(quality=100, method=4)))
    A['cells'], A['w'], A['h'] = new, W, H
    print('%-18s %dx%d -> %dx%d, %.1f MB less' % (name, im.width, im.height, W, H, save), flush=True); return save


if __name__ == '__main__':
    t = 0
    for j in sorted(glob.glob(D + '/p25/*.json')) + [D + '/escheat.json']:
        d = json.load(open(j)); s = sum(one(os.path.dirname(j), n, A, n in sys.argv[1:]) for n, A in d.items() if isinstance(A, dict) and A.get('cells') and (n in sys.argv[1:] or not sys.argv[1:]))
        if s: open(j, 'w').write(json.dumps(d, separators=(',', ':'))); t += s
    print('%.0f MB less' % t)
