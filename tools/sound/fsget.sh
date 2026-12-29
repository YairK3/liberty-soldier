#!/bin/sh
# fsget.sh <out-dir> <freesound sound page url>...   downloads the preview of CC0 sounds and prints a credits row for each.
# Refuses anything that isn't Creative Commons 0. Find pages with a web search for the site: its robots.txt keeps bots off /search.
D=$1; shift; mkdir -p "$D"
for U in "$@"; do
  H=$(curl -s --max-time 30 "$U"); N=$(echo "$U" | sed 's/.*sounds\/\([0-9]*\).*/\1/')
  echo "$H" | grep -q 'publicdomain/zero' || { echo "SKIP $N: not CC0 ($U)"; continue; }
  P=$(echo "$H" | grep -o 'https://cdn.freesound.org/previews[^"]*-hq.mp3' | head -1); [ -n "$P" ] || P=$(echo "$H" | grep -o 'https://cdn.freesound.org/previews[^"]*-lq.mp3' | head -1 | sed 's/-lq/-hq/')
  T=$(echo "$H" | grep -o '<title>[^<]*' | head -1 | sed 's/<title>//; s/Freesound - //'); O=$(echo "$P" | sed 's/mp3$/ogg/')
  curl -s -f --max-time 120 -o "$D/$N.ogg" "$O" || curl -s -f --max-time 120 -o "$D/$N.mp3" "$P" || { echo "FAIL $N"; continue; }
  echo "| \`$N\` | $T, $U | CC0 |"; sleep 1
done
