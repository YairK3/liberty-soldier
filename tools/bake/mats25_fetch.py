#!/usr/bin/env python3
"""Download the CC0 Poly Haven scans used by mats25.py (2k JPG: diffuse, displacement, OpenGL normal, AO/rough/metal).
   python3 tools/bake/mats25_fetch.py [dest-dir]     (default /tmp/t25/src; sets already in the ground baker's cache,
   /tmp/aaa/ground/src, are copied instead of downloaded; ~100 MB, kept out of the repo). Credits: assets/credits/terrain25.md"""
import hashlib, json, os, shutil, sys, urllib.request
ASH = ['rock_ground', 'rock_ground_02', 'rocks_ground_09', 'seaside_rock', 'aerial_beach_01', 'marble_cliff_06', 'rocks_ground_01', 'marble_cliff_01',
        'cliff_side', 'rocks_ground_08', 'mud_cracked_dry_03', 'rock_boulder_cracked']
HIVE = ['red_laterite_soil_stones', 'dry_ground_01', 'brown_mud_03', 'marble_cliff_03', 'red_mud_stones', 'aerial_grass_rock', 'rock_pitted_mossy', 'forrest_ground_01',
        'brown_mud_leaves_01', 'gravel_stones']                                          # hive25_mats.py
SETS = ASH + HIVE
MAPS = {'Diffuse': 'diff', 'Displacement': 'disp', 'nor_gl': 'nor', 'arm': 'arm'}
GROUND = '/tmp/aaa/ground/src'
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'ground-baker/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r: return r.read()
def main():
    dest = sys.argv[1] if len(sys.argv) > 1 else '/tmp/t25/src'
    os.makedirs(dest, exist_ok=True)
    for s in SETS:
        files = None
        for key, short in MAPS.items():
            name = f'{s}_{short}.jpg'; out = os.path.join(dest, name)
            if os.path.exists(out) and os.path.getsize(out) > 10000: continue
            if os.path.exists(os.path.join(GROUND, name)): shutil.copy(os.path.join(GROUND, name), out); continue
            if files is None: files = json.loads(get('https://api.polyhaven.com/files/' + s))
            f = files[key]['2k']['jpg']; data = get(f['url'])
            if hashlib.md5(data).hexdigest() != f['md5']: raise SystemExit('md5 mismatch: ' + f['url'])
            with open(out, 'wb') as fh: fh.write(data)
            print('got', out, len(data) // 1024, 'KB', flush=True)
if __name__ == "__main__": main()
