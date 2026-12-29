# Refrain (Swarm support, special type `refrain`)

The choir-leader of the Brood. Rules, effects and sound: `js/04o-refrain.js` (its header lists the fields a driven bug carries). Art and drawing: `js/07t-refrain25.js`. Test: `node tests/enemies/refrain.mjs [flat|25d]`.

## Behaviour
States (`RFS`): lead (stays 400 behind the others, out of sight if a rock allows it), wind (0.7 s), sing (3 s, a beat each second), back (runs to the others when you are within 200), cower, lash (0.45 s wind-up), hide (alone: to the nearest nest, at most 9 s), last (comes for you). `a.state` is never 0 while it hunts, which keeps the shared search and group tactics off it.
A song reaches 260 units: mends 34% of full health over 3 s (heavies 8%), 18% faster, no stagger. Never bosses, titans or other Refrains; one Refrain per bug, so songs never add up; a burning bug doesn't mend. Any real hit cuts the song and stuns the singer 1.2 s. Its death slows the bugs it was driving for 1.2 s. All numbers are in `RFR`.

## Art
One model (`tools/bake/swarm-refrain.js`, loaded by `swarm-run.mjs`), two layers that swap poses: `r r1 r2` = abdomen with the fan closed, half, open; `f f1 f2` = front with the arms held, raised, struck out. `a0` lights all plates of the half-open fan, `w0 w1 w2` a third each of the open one (the wave), `s2` is the shadow of the open fan. The rest (legs of set a, corpse, tumbling body, light-pass sheets) works as for every Swarm bug (docs/aaa/swarm25.md). It is not in the generated tables `SWL25`, `SW25PK`, `SWL`: `07t` adds its own at load.

Rebake:

    node tools/bake/swarm-run.mjs only=refrain tilt=55 out=/tmp/rf/b25     # 2.5D
    node tools/bake/swarm-run.mjs only=refrain out=/tmp/rf/top             # top-down
    python3 -I tools/swarm25/pack-refrain.py /tmp/rf/b25 /tmp/rf/top       # packs both and writes REFRAIN25

`layers=r2,f` bakes only those sheets (the others keep their layout if the folder already holds a bake); `angles=8 ss=1 preview=1 prevdir=<dir>` is a quick look. Always bake into a folder.

Memory: 27.4 MB decoded in 2.5D; the scales that keep it there are `SCALE` in the packer (the tumbling body is stored at 0.7).
