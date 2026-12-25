# 2.5D Swarm (tilted camera)

Work in progress for the 2.5D switch (off by default). The shared camera contract is `docs/25d.md` (owned by the renderer
thread); until it lands, the values below are used and live in `P25` (js/07o-swarm25.js).

## Camera and projection
- Orthographic, fixed heading, pitched 55 degrees above the horizon. World x = screen x, world y = down the screen, z = up.
- Drawing frame (world units): `(x, y * sin55 - z * cos55)` (`p25y(y, z)`).
- Sun fixed in world space: key light from the top-left, raised (the baker's `Ls`), cool fill from the bottom-right.

## Baking
- `node tools/bake/swarm-run.mjs tilt=55 [only=skitter,titan] [layers=r,f,g,s,d] [preview=1] [out=dir]` (NODE_PATH=/opt/node-tools/node_modules in the cloud).
- Same SDF creatures as the top-down bake (`tools/bake/swarm-models.js`); `build({ tilt: true })` lets a model change for the
  tilted view (sides and belly are now seen). The ray-marcher (`tools/bake/swarm.js`) takes `pitch`, `zc`, `t0` per view.
- One cell per yaw (32 yaws, cell i = yaw i/32 turns, same convention as `a.ang`); never rotated at run time.
  Square cells; the ground point (0, 0, 0) is at (0.5, ay) of every cell.
- Layers: `sw25-<type>-r` rear, `-f` front (cut where the rear is nearer the camera, so drawing r then f is correct from every
  side), `-g` glow (half res), `-s` ground shadow (quarter res, centred on the ground point, ay 0.5), `-d` corpse with shadow (16 yaws, 4 columns).
- Layout table: `swarm25.json` and `SWL25` in js/07o-swarm25.js.
