#!/usr/bin/env python3
"""Puts the menu stills of the vehicles pack (p25-run.mjs g-vehicles with=mech menu=1 out=/tmp/vm) into assets/painted/veh-menu.webp and prints the table for js/13-vehicles.js."""
import json, os, sys
from PIL import Image
D = sys.argv[1] if len(sys.argv) > 1 else '/tmp/vm'; J = json.load(open(D + '/g-vehicles.json')); out = {}; ims = []; x = 0; H = 0
def cell(n):
    X, Y, w, h, ax, ay = J[n]['cells'][0]; return Image.open(f'{D}/{n}.webp').convert('RGBA').crop((X, Y, X + w, Y + h)), ax, ay
for n in J:
    im, ax, ay = cell(n); ims.append((im, x)); out[n[2:]] = [x, 0, im.width, im.height, round(ax, 1), round(ay, 1), J[n]['ppu']]; x += im.width + 2; H = max(H, im.height)
s = Image.new('RGBA', (x, H)); [s.paste(im, (X, 0)) for im, X in ims]
s.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../assets/painted/veh-menu.webp'), 'WEBP', quality=90, method=6); print(s.size, json.dumps(out).replace('"', ''))
