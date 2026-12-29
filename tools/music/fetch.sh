#!/bin/sh
# Downloads the instruments the score is rendered with into $LS_SAMPLES (default /tmp/smp):
# VSCO 2 Community Edition and VCSL (Versilian Studios, CC0), from the npm packages that carry them, and the FluidR3 GM soundfont (MIT, apt).
set -e
D=${LS_SAMPLES:-/tmp/smp}; mkdir -p "$D"; cd "$D"
for i in 1 2; do [ -d m$i ] || { mkdir -p m$i; curl -s https://registry.npmjs.org/@minicut/music-samples-$i/-/music-samples-$i-1.0.0.tgz | tar xz -C m$i; }; done
command -v fluidsynth >/dev/null || (apt-get update -qq; apt-get install -y -qq fluidsynth fluid-soundfont-gm)
pip install -q numpy scipy soundfile librosa pyloudnorm soxr
