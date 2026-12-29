#!/usr/bin/env python3
"""CC0 Poly Haven scans (1k diffuse and displacement) for ashmarks25.js. python3 tools/bake/ashmarks25_fetch.py [dest] (default /tmp/aaa/scenery/src/lm, kept out of the repo)"""
import json, os, sys, urllib.request
SETS = ['rock_face_04', 'seaside_rock', 'rock_face', 'burned_ground_01', 'rusty_metal_02', 'rust_coarse_01', 'rock_boulder_cracked']
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'ground-baker/1.0'}), timeout=100).read()
dest = sys.argv[1] if len(sys.argv) > 1 else '/tmp/aaa/scenery/src/lm'; os.makedirs(dest, exist_ok=True)
for s in SETS:
    files = json.loads(get('https://api.polyhaven.com/files/' + s))
    for key, short in (('Diffuse', 'diff'), ('Displacement', 'disp')):
        out = os.path.join(dest, f'{s}_{short}.jpg')
        if not os.path.exists(out): open(out, 'wb').write(get(files[key]['1k']['jpg']['url']))
    print('ok', s, flush=True)
