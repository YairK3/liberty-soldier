# Props agent notes
- Baker: tools/bake/props.js (`node tools/bake/run.mjs props ss=2`, ~7 min, all items; `only=a,b` for a subset, which skips props.json).
- Baked (assets/painted/props-*.webp, propsglow-*, propstrim-*, props.json, ~9.6 MB): wreckpod, brokensentry, bunker (2 pages), flag, crate0/1,
  hatch, petal (planted pods; trim = category tint), tube (Gavel), misc sheet (samples, sample drop, mine, shield emitter, beacon,
  grenade, weapon cases, pack, resupply, falling pod body).
- Runtime js/07i-paint-props.js + hooks: DONE (see CLAUDE.md Painted art, Props paragraph). Tests pass. Screenshots in
  /mnt/project-files/painted-art-2/props/ (harness /tmp/props/shots.mjs, not committed).
- Possible polish: sandbags on the bunker are a bit pale; props stay at the old footprint size.
