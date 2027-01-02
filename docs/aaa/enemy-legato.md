# Legato (Swarm special)

Rules and effects `js/04o-legato.js` (its header is the short description), art tables `js/07t-legato25.js`, model `tools/bake/swarm-legato.js`, test `node tests/enemies/legato.mjs [only=flat|25d]`.

## How it plays
- **Perch**: every 1.5-2.4 s it scores nine places 190-340 units from the soldier (`legScore`: high ground at an edge, a rock to stand by, his flank, short way) and walks to the best one. `d.climb` lets it cross cliffs at 55% speed (`h25Climbs`, `h25BugMul` in 04m).
- **Strand**: 0.55 s wind-up (tail curls over the head, spinneret lights up), then a strand at 430 units/s at the spot where the soldier stands. Sidestep, dive, cover, shield domes, a melee swing or a stagger beat it.
- **Snare** `LEG.sn`, one at a time: 2.5 s, 40% speed, no sprint, pulled at 24 units/s. A dive, melee swing, stim (also at full health), jump pack or getting into a hull ends it, and so does stunning, staggering or killing the Legato, or getting 540 away. Then 4.2 s without strands. While snared a bare melee key stands over the soldier (`wPrompt`).
- **Resin** `LEG.pt`: at most 4 patches each (12 on the map), 12 s, speed x0.62, laid on the way between it and the soldier, never within 85 of him. Fire, flames and blasts burn it off, and fire spreads between touching patches.
- **Rushed** (within 135): runs along the slope or to the side; one weak nip.

## Art
- Three poses, each a type of its own on one rig: `legato` (tail behind), `legatom` (half up), `legatoa` (over the head). `legTick` eases `a.pose` 0..2 and picks `a.art25`. The body also leans (`a.pose25`) while the feet stay planted. The pose types are hidden (non-enumerable) entries in `SWL25.types` / `SWL.types`, so other missions never load them.
- Patches and beads are shaded from a height field at mission start (`legSprites`); threads are drawn live (`legThread`).
- 2.5D sheets: 17.7 MB decoded.

## Baking again
```
node tools/bake/swarm-run.mjs tilt=55 model=legato only=legato,legatom,legatoa out=<dir25>     # about 5 min
node tools/bake/swarm-run.mjs model=legato only=legato,legatom,legatoa out=<dir0>               # about 2 min
python3 -I tools/bake/legato-pack.py <dir25> <dir0>      # packs, copies, writes LEGART
node tools/swarm25/view.mjs types=legato assets=<dir25> act=walk figure=1 out=<dir>
```
A quick look: add `angles=8 layers=r,f,g preview=1 prevdir=<dir>` to the first line. The legs are the shared set `a`; hips, reach and gait are in `LGRIG` in the model file and are copied into the table by the packer.
