# halves chosen soft layers (shadows, glow) of the boss sheets: less graphics memory, no visible loss
import json,sys
from PIL import Image
base='assets/painted/'
d=json.load(open(base+'escheat.json'))
for n in ('e25-tower','e25-hopper','e25-hull'):
    a=d[n]; f=base+n+'-s.webp'; im=Image.open(f)
    if a['sppu']<a['ppu']/4*0.75: print('already',n); continue
    im.resize((im.width//2,im.height//2),Image.BOX).save(f,quality=88,method=6)
    a['scells']=[[round(v/2,2) for v in c] for c in a['scells']]; a['sppu']/=2
json.dump(d,open(base+'escheat.json','w'),separators=(',',':'))
