# Notary and Writs (Tithe field engineer and its stake guns)

Rules in `js/04o-notary.js` (numbers in `NT`), drawing in `js/07t-notary25.js`, model in `tools/bake/p25/notary.js`, test `node tests/enemies/notary.mjs`.

## How it plays
- The Notary stays behind the biggest machine near it. Every 6.5 s or so it walks to a spot and hammers in a Writ: 1.6 s, shown only by the hammer and its sparks. A hard hit (stagger) or a stun stops the work; so does standing on the spot. At most 2 Writs per Notary, 4 in all.
- `ntFind` picks the spot: sight line to the soldier, better his way ahead too (`ntRoute`), beside a rock, or on a ledge above him where the map has heights. Never within 190 of him or 300 of the drop and landing pads, never in rocks, nests or doorways.
- It welds hurt heavies and Sureties (12 HP/s, white arc) as long as the soldier is over 210 away from them. Under 180 it backs off; in arm's reach it spits a torch flame (0.4 s warning).
- A Writ is a unit of its own (`writ`, 110 HP, no armour): 0.8 s to unfold, a sweeping red line, 0.5 s of bright aim line, then two bolts. It needs line of sight, so cover and smoke stop it. It never moves (`tick` pins it), never comes from the unit mixes, lasts 40 s, and shuts down within a second when its Notary dies. Only Writs the soldier shoots count as kills.

## Art
Legs (6 walk frames and standing, 16 yaws), body (24), crane (4 poses x 24: folded, up, reach, down), wreck, tumbling body (6 turns x 6 yaws), Writ stake (shut, half, open x 8), Writ gun (32), dead Writ. Body, legs and crane are cut where one hides another, so draw them in the order body, legs, crane.

Bake (about 3 minutes each on a free machine):

    node tools/bake/p25-run.mjs notary with=_tithe,_tihelp                                      # nt-*, 2.5D, assets/painted/p25
    node tools/bake/p25-run.mjs notary with=_tithe,_tihelp top=1 out=assets/painted/ntt         # ntt-*, top-down

`only=nt-gun` bakes one sheet and merges its layout into `notary.json` when the run ends, so a cut-off run leaves sheets without a layout: run it again. The torch tips per pose are in the layout's `meta` and copied in `NT_TIP` (07t).
Memory (`node tools/perf/texmem.mjs p25/nt-`): 28 MB decoded in 2.5D. Each view loads only its own set, only on missions with Notaries.
