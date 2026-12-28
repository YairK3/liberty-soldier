"""Packs the Refrain's bakes into the game (docs/aaa/enemy-refrain.md):
  python3 -I tools/swarm25/pack-refrain.py <folder with the 2.5D bake> <folder with the top-down bake>
Writes assets/painted/sw25-refrain-*.webp (packed) and sw-refrain*.webp, and the table REFRAIN25 in js/07t-refrain25.js."""
import sys, os, json, re, shutil, glob, importlib.util
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..'); OUT = os.path.join(ROOT, 'assets/painted'); JS = os.path.join(ROOT, 'js/07t-refrain25.js')
s = importlib.util.spec_from_file_location('swpack', os.path.join(HERE, 'pack.py')); P = importlib.util.module_from_spec(s); s.loader.exec_module(P)
NAME = {'r0': 'r', 'f0': 'f'}  # the first pose keeps the names every bug has
SCALE = {'g': 0.5, 'a0': 0.7, 'w0': 0.7, 'w1': 0.7, 'w2': 0.7, 's': 0.8, 's2': 0.8}
src, top = sys.argv[1], sys.argv[2]
L = json.load(open(os.path.join(src, 'swarm25.json')))['types']['refrain']; lay, pk, mb = {}, {}, 0
for l, v in L.items():
    if not (isinstance(v, dict) and 'ay' in v): lay[l] = v; continue
    n = NAME.get(l, l); lay[n] = v; shape = l in ('dn', 'tn') or l[0] == 'n'
    t, m = P.pack(Image.open(os.path.join(src, 'sw25-refrain-%s.webp' % l)), v['c'], SCALE.get(l, 1), shape, os.path.join(OUT, 'sw25-refrain-%s.webp' % n), 92); pk['sw25-refrain-' + n] = t; mb += m
    print('%-4s cell %3d  %5.2f MB' % (n, v['c'], m))
T = json.load(open(os.path.join(top, 'swarm.json')))
for f in glob.glob(os.path.join(top, 'sw-refrain*.webp')): shutil.copyfile(f, os.path.join(OUT, os.path.basename(f)))
js = open(JS).read(); tab = json.dumps({'t25': lay, 'pk': pk, 'top': T}, separators=(',', ':'))
js = re.sub(r'/\*RF25<\*/.*?/\*>RF25\*/', lambda m: '/*RF25<*/' + tab + '/*>RF25*/', js, flags=re.S); open(JS, 'w').write(js)
print('2.5D decoded: %.1f MB' % mb)
