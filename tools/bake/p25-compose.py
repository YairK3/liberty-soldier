"""Compose baked p25 atlases into one check image: python3 tools/bake/p25-compose.py <dir> <out.png> <yaw,yaw,...> <layer> [layer ...]
layer = set:atlas[:firstCell[:cellsPerTurn[:dx,dy,dz]]]  (drawn in the order given; yaws are fractions of a turn, 0..1; the offset turns with the yaw)"""
import json, math, sys
from PIL import Image
D, out, yaws, layers = sys.argv[1], sys.argv[2], [float(v) for v in sys.argv[3].split(',')], sys.argv[4:]
KY, KZ, PPU, W, H = math.sin(math.radians(55)), math.cos(math.radians(55)), 8, 620, 560
sheet = Image.new('RGBA', (W * min(4, len(yaws)), H * ((len(yaws) + 3) // 4)), (98, 90, 82, 255)); cache = {}
def img(p):
    if p not in cache: cache[p] = Image.open(p).convert('RGBA')
    return cache[p]
for q, yaw in enumerate(yaws):
    X, Y = (q % 4) * W + W // 2 - 60, (q // 4) * H + H - 150
    for ps in ('-s', ''):
        for l in layers:
            f = (l.split(':') + [None] * 5)[:5]; m = json.load(open(f'{D}/{f[0]}.json'))[f[1]]; n = int(f[3] or m['n']); i = int(f[2] or 0) + round(yaw * n) % n; a = round(yaw * n) / n * 2 * math.pi
            o = [float(v) for v in f[4].split(',')] if f[4] else [0, 0, 0]; ox, oy, oz = o[0] * math.cos(a) - o[1] * math.sin(a), o[0] * math.sin(a) + o[1] * math.cos(a), o[2]
            if ps and not m['scells']: continue
            c, k = (m['scells'][i], PPU / m['sppu']) if ps else (m['cells'][i], PPU / m['ppu'])
            im = img(f'{D}/{f[1]}{ps}.webp').crop((c[0], c[1], c[0] + c[2], c[1] + c[3])); im = im.resize((max(1, round(c[2] * k)), max(1, round(c[3] * k))), Image.LANCZOS)
            sheet.alpha_composite(im, (max(0, round(X + ox * PPU - c[4] * k)), max(0, round(Y + (oy * KY - oz * KZ * (0 if ps else 1)) * PPU - c[5] * k))))
sheet.convert('RGB').save(out)
