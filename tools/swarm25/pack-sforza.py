"""Takes the Sforzando bakes into the game (docs/aaa/enemy-sforza.md):
  python3 tools/swarm25/pack-sforza.py <dir of the tilted bake> <dir of the top-down bake>
Packs the sw25-sforza* sheets like pack.py does, copies the sw-sforza* ones, and rewrites the tables between the markers in js/07t-sforza25.js."""
import sys, os, json, glob, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pack as P
from PIL import Image
JS = os.path.join(P.ROOT, 'js/07t-sforza25.js')


def main(d25, d0):
    T25 = json.load(open(d25 + '/swarm25.json'))['types']; T0 = json.load(open(d0 + '/swarm.json'))['types']; pk = {}; tot = 0
    for f in glob.glob(P.OUT + '/sw25-sforza*') + glob.glob(P.OUT + '/sw-sforza*'): os.remove(f)
    for t, L in T25.items():
        for l, v in list(L.items()):
            if not (isinstance(v, dict) and 'ay' in v): continue
            if t != 'sforza' and l in ('s', 'd', 'dn', 't', 'tn'): del L[l]; continue
            n = 'sw25-%s-%s' % (t, l); im = Image.open('%s/%s.webp' % (d25, n)); ll = l in ('nh', 'dn', 'tn')
            pk[n], mb = P.pack(im, v['c'], P.SCALE.get(l, 1), ll, '%s/%s.webp' % (P.OUT, n)); tot += mb; print('%-20s %5.1f MB' % (n, mb))
        if t != 'sforza': L.pop('rig', None)
    for t, L in T0.items():
        if t != 'sforza': L.pop('rig', None); L.pop('d', None)
        for l in ('r', 'f', 'x', 'd'):
            if l in L: shutil.copy('%s/sw-%s-%s.webp' % (d0, t, l), P.OUT)
    print('2.5D total %.1f MB decoded' % tot)
    s = open(JS).read(); a, b = s.index('/*SF<*/') + 7, s.index('/*>SF*/')
    s = s[:a] + json.dumps({'t25': T25, 'pk': pk, 't0': T0}, separators=(',', ':')) + s[b:]; open(JS, 'w').write(s)


if __name__ == '__main__': main(*sys.argv[1:])
