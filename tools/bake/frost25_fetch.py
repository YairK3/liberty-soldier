#!/usr/bin/env python3
"""Download the CC0 Poly Haven scans used by frost25_mats.py (2k JPG). python3 tools/bake/frost25_fetch.py [dest-dir]
   Uses mats25_fetch.py with its own list; the rock scans both share come from there. Credits: assets/credits/frost25.md"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mats25_fetch as F
F.SETS = ['snow_01', 'snow_02', 'snow_03', 'snow_05', 'snow_field_aerial', 'rocks_ground_04']
F.main()
