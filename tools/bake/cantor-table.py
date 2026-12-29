"""Puts the Cantor's bakes into the game: python3 -I tools/bake/cantor-table.py <top-down bake dir> <2.5D bake dir>
Copies the top-down sheets, packs the tilted ones (tools/swarm25/pack.py) and writes CANTOR_ART in js/04o-cantor.js (between /*CART<*/ and /*>CART*/)."""
import sys; sys.dont_write_bytecode = True
import os, json, shutil, importlib.util
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); OUT, JS = os.path.join(ROOT, 'assets/painted'), os.path.join(ROOT, 'js/04o-cantor.js')
s = importlib.util.spec_from_file_location('pack', os.path.join(ROOT, 'tools/swarm25/pack.py')); P = importlib.util.module_from_spec(s); s.loader.exec_module(P)
top, t25 = sys.argv[1:3]; T = {'top': {}, 't25': {}, 'pk': {}}; mb = [0, 0]
for t in ('cantor', 'cantorb'):
    T['top'][t] = json.load(open(top + '/swarm.json'))['types'][t]; T['t25'][t] = json.load(open(t25 + '/swarm25.json'))['types'][t]
    for l, v in T['top'][t].items():
        if isinstance(v, dict) and 'c' in v: n = 'sw-%s-%s.webp' % (t, l); shutil.copy(top + '/' + n, OUT); w, h = Image.open(top + '/' + n).size; mb[0] += w * h * 4 / 1048576
    for l, v in T['t25'][t].items():
        if isinstance(v, dict) and 'c' in v:
            n = 'sw25-%s-%s' % (t, l); r, m = P.pack(Image.open('%s/%s.webp' % (t25, n)), v['c'], P.SCALE.get(l, 1), l in ('nh', 'dn'), os.path.join(OUT, n + '.webp')); T['pk'][n] = r; mb[1] += m; print(n, round(m, 1), 'MB')
a = open(JS).read(); i, j = a.index('/*CART<*/') + 9, a.index('/*>CART*/'); open(JS, 'w').write(a[:i] + json.dumps(T, separators=(',', ':')) + a[j:])
print('textures: top-down %.1f MB, 2.5D %.1f MB' % tuple(mb))
