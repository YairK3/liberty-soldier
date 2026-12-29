"""Puts baked Legato sheets into the game (docs/aaa/enemy-legato.md):
  python3 -I tools/bake/legato-pack.py <2.5D bake dir> <top-down bake dir> [art dir [table json]]
Packs the 2.5D sheets with tools/swarm25/pack.py, copies the top-down ones, and writes the LEGART table in js/07t-legato25.js."""
import sys, os, json, re, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); sys.path.insert(0, os.path.join(ROOT, 'tools/swarm25'))
import pack as P
d25, dtop = sys.argv[1:3]; OUT = sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, 'assets/painted'); JS = os.path.join(ROOT, 'js/07t-legato25.js')
SCALE = {'t': 0.8, 'tn': 0.7, 'g': 0.5, 's': 0.6}
POSES = ['legato', 'legatom', 'legatoa']; T = {'t25': {}, 'pk': {}, 'top': {}}; mb = 0
def layouts(d, name):
    p = os.path.join(d, name); return json.load(open(p))['types'] if os.path.exists(p) else {}
L = layouts(d25, 'swarm25.json')
for t in POSES:
    if t not in L: continue
    q = dict(L[t]); base = t == 'legato'
    for l in list(q):
        if not (isinstance(q[l], dict) and 'c' in q[l] and 'ay' in q[l]): continue
        if not base and l not in ('r', 'f', 'g', 'nh', 's'): del q[l]; continue  # the poses only need the living body
        nm = 'sw25-%s-%s' % (t, l); src = os.path.join(d25, nm + '.webp')
        if not os.path.exists(src): del q[l]; continue
        ll = l in ('nh', 'dn', 'tn'); r, m = P.pack(P.Image.open(src), q[l]['c'], SCALE.get(l, 1), ll, os.path.join(OUT, nm + '.webp')); T['pk'][nm] = r; mb += m; print('%-20s %5.2f MB' % (nm, m))
    if not base: q.pop('rig', None)
    T['t25'][t] = q
L = layouts(dtop, 'swarm.json')
for t in POSES:
    if t not in L: continue
    q = dict(L[t]);
    if t != 'legato': q.pop('d', None); q.pop('rig', None)
    for l in ('r', 'f', 'x', 'd'):
        if l in q: shutil.copy(os.path.join(dtop, 'sw-%s-%s.webp' % (t, l)), OUT)
    T['top'][t] = q
s = open(JS).read(); s = re.sub(r'/\*LEGART<\*/.*?/\*>LEGART\*/', lambda m: '/*LEGART<*/' + json.dumps(T, separators=(',', ':')) + '/*>LEGART*/', s, flags=re.S); open(JS, 'w').write(s); print('2.5D sheets: %.1f MB decoded' % mb)
