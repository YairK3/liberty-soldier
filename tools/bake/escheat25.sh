#!/bin/sh
# Bake the 2.5D Escheat (tools/bake/p25/escheat.js) into assets/painted/e25-*.webp and escheat.json. About 25 minutes on 4 cores.
cd "$(dirname "$0")/../.." || exit 1
b() { node tools/bake/p25-run.mjs escheat with=_tithe out=assets/painted ppu=1.25 ss=2 only="$1"; }
b tower & b hopper & b fallen,slump,gun & b hull,foot,thigh,shin & wait
python3 "$(dirname "$0")/escheat25_shrink.py" # softest shadows at half size
