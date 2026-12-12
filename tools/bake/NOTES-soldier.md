# Soldier painted art, part 2: notes

Bake: `node tools/bake/run.mjs soldier part=body|guns|extra [only=a,b] [step=n]`, then `node tools/bake/soldier-merge.mjs`
(merges the per-part manifests into `assets/painted/sol2.json`). Move `assets/painted/_preview-*.png` out (to /tmp/preview/soldier/).
A full body atlas takes ~13 s; all three parts ~8 min.

Done
- tools/bake/soldier.js: analytic height-primitive trooper (3 weights l/m/h), 4 poses (rifle, heavy, shoulder, pistol),
  17 guns (primaries, sidearms, support incl. w2), 4 packs, 5 cape sway frames, prone and dead poses. 32 angles, s = 8 px per
  model unit (6.4 px per world unit), prone/dead s = 6. Layers: colour, -trim (neutral shaded trim, tinted at runtime), -glow.
- js/07f-paint-soldier.js: runtime (paintSoldier2, paintCape2, paintSoldierBody2, paintDeadSoldier, paintGlowSoldier);
  07c paintSoldier/paintCape/paintSoldierBody dispatch to it, paintGlow calls paintGlowSoldier; 09 drawDeadSoldier hook.

- Full bakes done (20 MB), merged into sol2.json; part-1 soldier files removed. In-game checked (screenshots in
  /mnt/project-files/painted-art-2/soldier/); logic + smoke tests pass.

Left / ideas
- Sprint "port arms" and the arm-only reload pose are not separate atlases (the whole body tilts a little on reload).
- Gun is drawn under the arms, so long rifles show mostly the barrel from above; could bake per-gun arm overlays.
