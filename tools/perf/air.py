#!/usr/bin/env python3
"""python3 -I tools/perf/air.py [prefix ...]     how much graphics memory the painted sheets spend on fully transparent pixels, worst first.

Prefixes are paths under assets/painted/ as in texmem.mjs; without any: every 2.5D set. A tightly packed sheet of rounded pieces is still a third to a half
air; well above that means cells that were never cut (see tools/bake/p25-fit.py, tools/swarm25/pack.py, tools/bake/d25-pack.py)."""
import glob, os, sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
D = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/painted')) + '/'
ask = sys.argv[1:] or ['sw25-', 't25/', 't25h/', 't25f/', 'd25-', 'e25-', 'p25/']
R = []
for f in sorted({f for p in ask for f in glob.glob(D + p + '**', recursive=True) if f.endswith('.webp')}):
    im = Image.open(f); mb = im.width * im.height * 4 / 1048576; a = 0 if im.mode != 'RGBA' else float((np.asarray(im)[:, :, 3] == 0).mean()); R.append((mb * a, mb, a, im.size, f[len(D):]))
S = {}
for w, mb, a, _, f in R: k = next(p for p in ask if f.startswith(p)); q = S.setdefault(k, [0, 0]); q[0] += w; q[1] += mb
for k, (w, mb) in S.items(): print('%-10s %5.0f MB, %5.0f of it air' % (k, mb, w))
for w, mb, a, s, f in sorted(R, reverse=True)[:40]: print('%6.1f MB air of %5.1f (%3.0f%%)  %dx%d  %s' % (w, mb, a * 100, *s, f))
