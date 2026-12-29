#!/usr/bin/env python3
"""Shrinks freshly baked p25 sheets to the memory allowance (docs/25d.md, Memory). Run after p25-run.mjs; p25-all.sh does it by itself.

  python3 tools/bake/p25-fit.py [set ...]        every set by default; atlases already fitted are skipped (their layout has "fit")

Colour goes down to the density in PPU, trim to 3/4 of the colour's size, normals and height to half, glow to a quarter, the ground
shadow to SHADOW. Cells keep whole pixel positions. A new bake of an atlas writes a layout without "fit", so it is fitted again."""
import json, os, sys, glob
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/painted/p25/')
CAP = 4.5       # colour px per world unit, unless named here (longest prefix wins)
PPU = {'sol-prone': 4, 'sol-dead': 4, 'kit-cape': 4, 'kit-beacon': 6, 'kit-nades': 6, 'kit-samples': 6, 'kit-mine': 6, 'kit-blackbox': 6,
       'mech-torso': 3.7, 'mech-torsow': 2.6, 'mech-legs': 3, 'mech-rover': 3.3, 'mech-roverw': 2.5, 'mech-rgun': 4.2, 'tur-atgun': 3.6, 'tur-hmg': 4, 'tur-wall': 4,
       'veh-skiff': 3.2, 'veh-rider': 3.4, 'veh-hearth': 3.7, 'veh-rotary': 3.7, 'veh-hshield': 3.2, 'veh-rgl': 4.2, # vehicles gear pack
       'ship-jet': 2.8, 'ship-podgavel': 4, 'prop-vault': 3.2, 'prop-batgun': 3.2, 'prop-dish': 3.2, 'prop-pod': 4, 'prop-sentry': 4, 'prop-wreck': 3.4,
       'obj-dish': 4, 'obj-rotor': 4, 'obj-shelter': 3.2, 'obj-lifter': 3.2, 'camp-gate': 4, 'camp-gone': 3.6}
PPU.update({'md-': 2.4, 'mdt-': 2.9})
SHADOW = 0.75
K = {'t': 0.75, 'n': 0.5, 'h': 0.5, 'g': 0.25}

def cells(im, C, f, W, H):  # every cell resampled by exactly f into its new place
    out = Image.new('RGBa', (W, H)); src = im.convert('RGBa'); N = []
    for x, y, w, h, ax, ay in C:
        X, Y, w2, h2 = int(x * f), int(y * f), max(1, int(w * f)), max(1, int(h * f))
        if w > 0 and h > 0: out.paste(src.resize((w2, h2), Image.Resampling.LANCZOS if f > 0.6 else Image.Resampling.BOX, box=(x, y, min(im.width, x + w2 / f), min(im.height, y + h2 / f))), (X, Y))
        N.append([X, Y, w2, h2, round(ax * f, 3), round(ay * f, 3)])
    return out, N

def save(im, p): im.convert('RGBA').save(p, 'WEBP', quality=93, method=4, alpha_quality=100)

def fit(name, A):
    p = lambda l: D + name + ('' if l == 'c' else '-' + l) + '.webp'
    keys = [k for k in PPU if name.startswith(k)]; cap = PPU[max(keys, key=len)] if keys else CAP
    f = min(1, cap / A['ppu']); c = Image.open(p('c')); up = lambda v: (int(v * f) + 4) // 4 * 4
    W, H = up(c.width), up(c.height); C = A['cells']; new = None
    for l in 'cthng':
        if not os.path.exists(p(l)): continue
        im = Image.open(p(l)).convert('RGBA')
        if im.size != c.size: im = im.resize(c.size)
        im, new = cells(im, C, f, W, H); k = K.get(l, 1)
        if k < 1: im = im.resize((int(W * k), int(H * k)), Image.Resampling.BOX)
        save(im, p(l))
    A['cells'] = new; A['ppu'] = A['ppu'] * f; A['w'], A['h'] = W, H
    if A.get('scells') and os.path.exists(p('s')):
        im = Image.open(p('s')).convert('RGBA'); im, A['scells'] = cells(im, A['scells'], SHADOW, int(im.width * SHADOW) + 1, int(im.height * SHADOW) + 1); save(im, p('s')); A['sppu'] *= SHADOW
    A['fit'] = 1

if __name__ == '__main__':
    todo = []
    for j in sorted(glob.glob(D + '*.json')):
        if sys.argv[1:] and os.path.basename(j)[:-5] not in sys.argv[1:]: continue
        d = json.load(open(j)); n = [k for k, A in d.items() if A.get('cells') and not A.get('fit')]
        for k in n: fit(k, d[k])
        if n: open(j, 'w').write(json.dumps(d, separators=(',', ':')))
        print(os.path.basename(j), len(n), 'fitted', flush=True)
