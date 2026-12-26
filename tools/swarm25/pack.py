"""Packs baked cell sheets tightly: every cell is cut to what is drawn in it and the pieces are laid out in one sheet, at most 4096 px a side.
A square cell of a bug is two thirds air, and graphics memory is paid for the air too (docs/25d.md, Memory).

  python3 -I tools/swarm25/pack.py <dir with square-cell sheets and swarm25.json> [...]   the 2.5D Swarm: packs what is in the folders, keeps the rest
Writes assets/painted/sw25-*.webp and the table SW25PK in js/07q-swarm25pack.js: { c: cell size after scaling, r: [x, y, w, h, ox, oy] per cell },
ox, oy = where the piece sits in its cell; w = 0: nothing there. The layouts (SWL25) stay in units of a whole cell and don't change.
Other sheets: import pack(image, cell, scale, lossless, path) and keep your own table.
"""
import sys, os, json, re
import numpy as np
from multiprocessing import Pool
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
OUT, JS = os.path.join(ROOT, 'assets/painted'), os.path.join(ROOT, 'js/07q-swarm25pack.js')
MAXW, PAD = 4096, 2


def shelves(boxes, W):
    x = y = h = 0; pos = {}
    for i in sorted(range(len(boxes)), key=lambda i: (-boxes[i][3], -boxes[i][2], i)):
        w, bh = boxes[i][2], boxes[i][3]
        if not w: continue
        if x + w + PAD > W: x = 0; y += h; h = 0
        pos[i] = (x, y); x += w + PAD; h = max(h, bh + PAD)
    return pos, y + h


def pack(im, cell, scale=1.0, lossless=False, path=None, quality=93):
    """im: a sheet of square cells of `cell` px, row by row. Returns { c, r } and saves the packed sheet."""
    im = im.convert('RGBA'); cols, rows = im.width // cell, im.height // cell; c = max(8, round(cell * scale)); cells, boxes = [], []
    for j in range(cols * rows):
        x, y = (j % cols) * cell, (j // cols) * cell; q = im.crop((x, y, x + cell, y + cell))
        if c != cell: q = q.convert('RGBa').resize((c, c), Image.LANCZOS if not lossless else Image.BOX).convert('RGBA')
        a = np.asarray(q)[:, :, 3] > 1
        if not a.any(): cells.append(None); boxes.append((0, 0, 0, 0)); continue
        ys, xs = np.flatnonzero(a.any(1)), np.flatnonzero(a.any(0)); x0, y0, x1, y1 = max(0, xs[0] - 1), max(0, ys[0] - 1), min(c, xs[-1] + 2), min(c, ys[-1] + 2)
        cells.append(q.crop((x0, y0, x1, y1))); boxes.append((int(x0), int(y0), int(x1 - x0), int(y1 - y0)))
    best = None; area = sum((b[2] + PAD) * (b[3] + PAD) for b in boxes); wide = max(b[2] for b in boxes) + PAD
    for k in range(24):  # the width that wastes least
        W = int(min(MAXW, max(wide, area ** 0.5 * (0.8 + k * 0.05)))); W = (W + 3) // 4 * 4; pos, H = shelves(boxes, W); H = (H + 3) // 4 * 4
        if H <= MAXW and (best is None or W * H < best[0] * best[1]): best = (W, H, pos)
    assert best, 'does not fit in %d px: scale it down' % MAXW
    W, H, pos = best; out = Image.new('RGBA', (W, H)); r = []
    for j, b in enumerate(boxes):
        if not b[2]: r += [0, 0, 0, 0, 0, 0]; continue
        out.paste(cells[j], pos[j]); r += [pos[j][0], pos[j][1], b[2], b[3], b[0], b[1]]
    if path: out.save(path, 'WEBP', quality=50 if lossless else quality, method=4 if not lossless else 2, lossless=lossless)
    return {'c': c, 'r': r}, W * H * 4 / 1048576


# sheets smaller than they were baked: a body in the air is on screen for a second and turning, shadows and glows are soft
SCALE = {'t': 0.75, 'tn': 0.7, 'g': 0.5, 's': 0.6}


def sheets(L):  # name -> (cell px, scale, lossless)
    o = {}
    for t, T in L['types'].items():
        for l, v in T.items():
            if isinstance(v, dict) and 'c' in v and 'ay' in v: o['sw25-%s-%s' % (t, l)] = (v['c'], SCALE.get(l, 1), l in ('nh', 'dn', 'tn'))
    F, B, S = L.get('flyer25'), L.get('burrower25'), L.get('shield25')
    if F: o.update({'sw25-flyer25': (F['c'], 1, 0), 'sw25-flyer25-s': (F['s']['c'], 0.6, 0), 'sw25-flyer25-nh': (F['nh']['c'], 1, 1)})
    if B:
        for b in ('ash', 'hive', 'frost'): o['sw25-mound-' + b] = (B['m']['c'], 1, 0); o['sw25-breach-' + b] = (B['e']['c'], 1, 0)
        o['sw25-mound-g'] = (B['m']['g'], 1, 0)
        if 'nh' in B['m']: o['sw25-mound-nh'] = (B['m']['nh'], 1, 1); o['sw25-breach-nh'] = (B['e']['nh'], 1, 1)
    if S:
        o.update({'sw25-shield': (S['c'], 1, 0), 'sw25-shield-s': (S['s']['c'], 1, 0)})
        if 'nh' in S: o['sw25-shield-nh'] = (S['nh'], 1, 1)
    return o


def one(job):
    d, f, spec = job; n = f[:-5]; p = os.path.join(OUT, f)
    if spec:
        im = Image.open(os.path.join(d, f)); t, mb = pack(im, spec[0], spec[1], bool(spec[2]), p); return n, t, '%6.1f -> %5.1f MB' % (im.width * im.height * 4 / 1048576, mb)
    if re.match(r'sw25-legs-.-n$', n): # normals only, at most a third of a unit wide on screen: half size does
        im = Image.open(os.path.join(d, f)).convert('RGBA'); im.convert('RGBa').resize((im.width // 2, im.height // 2), Image.BOX).convert('RGBA').save(p, 'WEBP', lossless=True, quality=50, method=2); return n, None, 'half size'
    with open(os.path.join(d, f), 'rb') as a, open(p, 'wb') as b: b.write(a.read())
    return n, None, 'copied'


def main(dirs):
    L = json.load(open(os.path.join(OUT, 'swarm25.json'))); T = {}
    if os.path.exists(JS): T = json.loads(re.search(r'/\*PK<\*/(.*?)/\*>PK\*/', open(JS).read(), re.S).group(1))
    S = sheets(L); jobs = {}
    for d in dirs: # later folders win
        for f in sorted(os.listdir(d)):
            if f.endswith('.webp') and f.startswith('sw25-'): jobs[f] = (d, f, S.get(f[:-5]))
    with Pool(int(os.environ.get('JOBS', os.cpu_count()))) as pool:
        for n, t, msg in pool.imap_unordered(one, jobs.values()):
            if t: T[n] = t
            print('%-24s %s' % (n, msg), flush=True)
    with open(JS, 'w') as h:
        h.write('/* Where each cell of the 2.5D Swarm\'s sheets lies: written by tools/swarm25/pack.py, don\'t edit. { c: cell px, r: [x, y, w, h, ox, oy] per cell } */\nconst SW25PK = /*PK<*/' + json.dumps(dict(sorted(T.items())), separators=(',', ':')) + '/*>PK*/;\n')


if __name__ == '__main__': main(sys.argv[1:])
