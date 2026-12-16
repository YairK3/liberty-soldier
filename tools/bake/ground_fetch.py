#!/usr/bin/env python3
"""Download the CC0 Poly Haven texture sets the ground baker (ground2.py) relights.
   python3 tools/bake/ground_fetch.py [dest-dir]     (default /tmp/aaa/ground/src; ~170 MB, kept out of the repo)
   Each set: diffuse, displacement, OpenGL normal and the AO/rough/metal pack, 2k JPG. Credits: assets/credits/ground.md"""
import json, os, sys, urllib.request, hashlib
SETS = ['dry_ground_01', 'red_laterite_soil_stones', 'rock_ground', 'brown_mud_03', 'cracked_red_ground',
        'burned_ground_01', 'dry_riverbed_rock', 'rock_boulder_dry', 'rock_ground_02', 'aerial_beach_01', 'sand_01',
        'snow_02', 'snow_03', 'snow_01', 'gravel_stones', 'aerial_rocks_02', 'aerial_ground_rock']
MAPS = {'Diffuse': 'diff', 'Displacement': 'disp', 'nor_gl': 'nor', 'arm': 'arm'}
RES = '2k'
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'ground-baker/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r: return r.read()
def main():
    dest = sys.argv[1] if len(sys.argv) > 1 else '/tmp/aaa/ground/src'
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else SETS
    os.makedirs(dest, exist_ok=True)
    for s in only:
        files = None
        for key, short in MAPS.items():
            out = os.path.join(dest, f'{s}_{short}.jpg')
            if os.path.exists(out) and os.path.getsize(out) > 10000: continue
            if files is None: files = json.loads(get('https://api.polyhaven.com/files/' + s))
            f = files[key][RES]['jpg']; data = get(f['url'])
            if hashlib.md5(data).hexdigest() != f['md5']: raise SystemExit('md5 mismatch: ' + f['url'])
            open(out, 'wb').write(data); print('got', out, len(data) // 1024, 'KB', flush=True)
main()
