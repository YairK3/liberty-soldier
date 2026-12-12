# bugs agent notes (painted art part 2)
Bake: `NODE_PATH=/opt/node-tools/node_modules node tools/bake/run.mjs bugs w=3` (~4 min, 13.5 MB). Partial: only=<types|legs|corpses|extra>, step=8 (test angles), manifest=0.
Preview crops: /tmp/bugs/crop.py (PIL) writes contact sheets to /tmp/preview/bugs/.
Done:
- [x] bake script (bugs.js): bodies 32 angles (titan split into bug-titan-0/1, 4x4 each), glow masks, corpses 16 angles, leg segments, shield plate, wings, mounds, bile.
- [x] full bake committed
Left:
- [x] runtime js/07e-paint-bugs.js: bodies, painted legs along IK (paintLegs), flyer wings (paintFlyer), mound (paintMound), corpses (paintCorpse), bile (paintPuddle/paintGlob), shield plate (paintShield), glow (paintGlowBugs from 08-fx); 07c paintBug/pSil delegate
- screenshot harness: /tmp/bugs/shots.mjs (copy of /home/user/shots/shots2.mjs with bug scenes; zoom forced by overriding updateZoom)
- [x] screenshots (/mnt/project-files/painted-art-2/bugs/), logic + smoke pass, CLAUDE.md paragraph
Possible follow-ups: bile splats (cells 4-7) unused; flyer shadow still procedural (soft blobs).
