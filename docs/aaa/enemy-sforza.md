# Sforzando (Swarm, `sforza`)

Swollen runner that bursts. Rules, sounds, blast and the red ground before it: `js/04o-sforza.js` (numbers in `SF`). Art tables and drawing, both views: `js/07t-sforza25.js`.
Model: `tools/bake/swarm-sforza.js`. Test: `node tests/enemies/sforza.mjs [only=flat|25d]`.

## Behaviour
- Runs with the pack; within `SF.near` 70 units (and in sight) it digs in (`a.state` 1), shrieks, swells for `SF.brace` 0.55 s and bursts: radius 85, 40 damage at the centre,
  falling to 30% at the edge; half in a dive, prone or jump. Domes and Blast Lining work, walls and cliffs give cover in 2.5D.
- A stun or being thrown calls the swelling off; a stagger holds it up.
- Shot dead it fizzes 0.16 s (`a.doom`) and bursts where it stands: 150 damage and a shove to the bugs round it. The next Sforzando goes 0.14 s later plus its distance. Kills count for whoever set it off.
- Killed by hand the fuse is 0.5 s. A silent takedown, or a kill while stunned: no burst (`a.limp`). Burning: firestorm and a fire patch instead of bile puddles.
- Bugs with nothing better to do step away from a swelling one (`sfShy`). Death cause "Sforzando burst", never counted as friendly fire.

## Art
- `sforza` = at rest, `sforza1..3` = the same body with the sac filling (`a.sw` 0..1 picks one). They are extra body sheets, not units: `ALIENS.sforza1..3` are hidden aliases for the drawing code.
- Legs, gait, hurt flash, tumble and corpse come from the Swarm's own drawing (`sw25Alien`, `swarmAlien`); `sfRig` widens the stance while it is dug in; `sfInner*` adds the throbbing light in the sac.
- Sheets load only when the mission's roster has the unit (`specialOn`), the tilted ones only in 2.5D.

## Rebake
```
export NODE_PATH=/opt/node-tools/node_modules
T=sforza,sforza1,sforza2,sforza3
node tools/bake/swarm-run.mjs tilt=55 model=sforza only=$T out=/tmp/sf/b25
node tools/bake/swarm-run.mjs         model=sforza only=$T out=/tmp/sf/b0
python3 tools/swarm25/pack-sforza.py /tmp/sf/b25 /tmp/sf/b0
```
The packer writes the images to `assets/painted/` and the layout tables between the markers in `js/07t-sforza25.js` (never `SWL25`, `SW25PK` or `SWL`). Quick look: add `angles=8 layers=r,f,s,d preview=1 prevdir=/tmp/sf`.

The skin of the sac is a mode of the shared baker: a material with `wear` 2.3..3 gets blood vessels, dark thick patches and thin ones the light comes through (`memb` in `swarm.js`); all other materials stay below 1.4 and bake as before.
`08-fx.js` skips the generic eye glow for special enemies that bring their own `lights`.
Memory: 21.7 MB decoded for the 2.5D sheets.
