#!/bin/bash
# The Cantor's art, both views: tools/bake/cantor.sh <work dir>  (about 20 minutes on 4 shared cores; models in swarm-cantor.js)
set -e; D=${1:?work dir}; cd "$(dirname "$0")/../.."; mkdir -p "$D/top" "$D/t25"
for t in cantor:r,f,x:r,f,g,s,nh cantorb:r,f,x,d:r,f,g,s,nh,d,dn; do IFS=: read -r n a b <<< "$t"
  node tools/bake/swarm-run.mjs only=$n layers=$a ppu=0.9 out="$D/top"; node tools/bake/swarm-run.mjs tilt=55 only=$n layers=$b ppu=0.9 out="$D/t25"; done
python3 -I tools/bake/cantor-table.py "$D/top" "$D/t25"
