#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
  exec python3 play.py
fi
echo "Python 3.8 or later is needed for the local launcher. See START-HERE.md."
read -r answer
