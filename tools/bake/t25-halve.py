"""Halves the normal and shadow sheets of big 2.5D rock atlases to save graphics memory (the shapes in them are soft).
Run once after baking them, then `node tools/bake/t25-table.mjs`:  python3 tools/bake/t25-halve.py hv-rocks hv-rocks-l
A sheet that is already halved is left alone."""
import json, os, sys
import numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(__file__), '../../assets/painted/t25/')

def half(im):
    """Box-filters with the colour weighted by alpha, so nothing dark creeps in from the empty parts."""
    if im.mode != 'RGBA':
        return im.reduce(2)
    a = np.asarray(im, np.float32); w = a[..., 3:] / 255
    s = lambda v: (v[::2, ::2] + v[1::2, ::2] + v[::2, 1::2] + v[1::2, 1::2]) / 4
    al = s(w); return Image.fromarray(np.dstack([s(a[..., :3] * w) / np.maximum(al, 1e-4), al * 255]).round().clip(0, 255).astype('uint8'), 'RGBA')

for name in sys.argv[1:]:
    J = json.load(open(D + name + '.json')); cw, ch = J['cell']; W = cw * J['cols']
    n = Image.open(D + name + '-n.webp')
    if n.width == W:
        half(n).save(D + name + '-n.webp', quality=92, alpha_quality=95, method=6, exact=True)
    s = Image.open(D + name + '-s.webp'); S = J['shadow']
    if S['cell'][0] >= cw:
        half(s).save(D + name + '-s.webp', quality=85, method=6)
        S['cell'] = [v // 2 for v in S['cell']]
        for k in ('unit', 'ox', 'oy'): S[k] /= 2
        json.dump(J, open(D + name + '.json', 'w'), separators=(',', ':'))
    print(name, Image.open(D + name + '-n.webp').size, Image.open(D + name + '-s.webp').size)
