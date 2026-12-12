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

Left / ideas
- In-game check of scale (SOL2.k = 1.25 world per model unit), trim tint brightness, cape frames.
- Old part-1 soldier files (soldier-*.webp, cape.webp, soldierglow.webp, soldier.json) can go once part 2 is confirmed.
