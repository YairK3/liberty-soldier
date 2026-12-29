#!/usr/bin/env python3
"""Cuts straight-down p25 bakes (pitch 90, 32 yaws) into the centred 8-column grids of js/07j-paint-vehicles.js, and prints their PV entries.
  python3 tools/bake/p25-topgrid.py <layout.json> [name=ppu ...]"""
import json, math, os, sys
from PIL import Image
J = sys.argv[1]; D = os.path.dirname(J); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/painted/')
want = dict(a.split('=') for a in sys.argv[2:])
for name, A in json.load(open(J)).items():
    if want and name not in want: continue
    im = Image.open(os.path.join(D, name + '.webp')).convert('RGBA'); f = float(want.get(name, A['ppu'])) / A['ppu']; C = A['cells']
    r = max(max(ax, w - ax, ay, h - ay) for x, y, w, h, ax, ay in C); n = 4 * math.ceil((r * f + 2) / 2)
    sheet = Image.new('RGBA', (n * 8, n * math.ceil(len(C) / 8)))
    for i, (x, y, w, h, ax, ay) in enumerate(C):
        big = Image.new('RGBa', (round(n / f), round(n / f))); big.paste(im.crop((x, y, x + w, y + h)).convert('RGBa'), (round(n / f / 2 - ax), round(n / f / 2 - ay)))
        sheet.paste(big.resize((n, n), Image.Resampling.LANCZOS).convert('RGBA'), (i % 8 * n, i // 8 * n))
    sheet.save(OUT + name + '.webp', 'WEBP', quality=90, method=5)
    print(f"'{name}': [{n}, {round(n / (A['ppu'] * f), 2)}, 8],", sheet.size)
