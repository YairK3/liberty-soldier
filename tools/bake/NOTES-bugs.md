# bugs agent notes (painted art part 2)
Bake: `NODE_PATH=/opt/node-tools/node_modules node tools/bake/run.mjs bugs w=3` (~4 min, 13.5 MB). Partial: only=<types|legs|corpses|extra>, step=8 (test angles), manifest=0.
Preview crops: /tmp/bugs/crop.py (PIL) writes contact sheets to /tmp/preview/bugs/.
Done:
- [x] bake script (bugs.js): bodies 32 angles (titan split into bug-titan-0/1, 4x4 each), glow masks, corpses 16 angles, leg segments, shield plate, wings, mounds, bile.
- [x] full bake committed
Left:
- [ ] runtime js/07e-paint-bugs.js: bodies (new layout from bugs.json), painted legs along IK, flyer wings, mound, corpses, bile/lobs, shield plate; update paintBug/paintGlow in 07c
- [ ] screenshots, tests, CLAUDE.md paragraph
